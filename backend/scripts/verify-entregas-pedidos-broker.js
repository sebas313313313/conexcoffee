import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import BrokerPedidosService from '../modules/brokers/BrokerPedidosService.js';

// Todo se revierte: ni envíos, pagos ni reasignaciones de prueba se conservan.
let outer;
try {
  outer=await sequelize.transaction({logging:false});
  const rows=async(sql,replacements={},transaction=outer)=>(await sequelize.query(sql,{replacements,transaction,logging:false}))[0];
  const [broker]=await rows(`SELECT id,usuario_id,empresa_exportadora_is AS empresa_id FROM personas.brokers
    WHERE activo=true AND empresa_exportadora_is IS NOT NULL ORDER BY id LIMIT 1`);
  const [pedido]=await rows(`SELECT id,contenedor_id FROM finanzas.pedidos_internacionales
    WHERE contenedor_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM logistica.entregas_pedidos_broker e WHERE e.pedido_id=pedidos_internacionales.id)
    ORDER BY id LIMIT 1`);
  assert.ok(broker && pedido,'Se requiere un broker activo y un pedido con contenedor sin envío para la prueba reversible');
  await rows('UPDATE logistica.contenedores_virtuales SET broker_destino_id=:broker,empresa_exportadora_id=:empresa WHERE id=:id',
    {broker:broker.id,empresa:broker.empresa_id,id:pedido.contenedor_id});
  await rows(`UPDATE finanzas.pedidos_internacionales SET monto_total_usd=100,monto_anticipo_usd=30,monto_saldo_usd=70,
    estado='ANTICIPO_PAGADO_RESERVADO',fecha_pedido=now()-interval '2 days' WHERE id=:id`,{id:pedido.id});
  await rows('DELETE FROM finanzas.transacciones_pagos WHERE pedido_id=:id',{id:pedido.id});
  const db={query:(sql,options)=>sequelize.query(sql,{...options,transaction:options.transaction||outer,logging:false}),
    transaction:work=>sequelize.transaction({transaction:outer,logging:false},work)};
  const service=new BrokerPedidosService(db);
  const actor={id:broker.usuario_id,rol_principal:'BROKER'};
  const envio={empresa_courier:'Verificación reversible',numero_guia_rastreo:randomUUID(),destinatario:'Destinatario de prueba',
    direccion_entrega:'Dirección de prueba',ciudad:'Ciudad',pais:'País',fecha_envio:new Date(Date.now()-3600000).toISOString()};
  const entrega={fecha_entrega:new Date().toISOString(),recibido_por:'Destinatario de prueba'};
  const pay=async(amount,status='EXITOSO')=>rows(`INSERT INTO finanzas.transacciones_pagos
    (pedido_id,tipo_etapa_pago,pasarela_nombre,identificador_transaccion_externo,monto_usd,tasa_cambio_aplicada_cop,monto_equivalente_cop,estado_pago)
    VALUES (:id,'ANTICIPO_RESERVA','Verificación reversible',:ref,:amount,4000,:cop,:status)`,
    {id:pedido.id,ref:randomUUID(),amount,cop:amount*4000,status});
  assert.equal((await service.movimiento(pedido.id,envio,actor)).estado,'ENVIADO');
  await assert.rejects(service.movimiento(pedido.id,envio,actor),e=>e.statusCode===409);
  await pay(30);
  await pay(70,'FALLIDO');
  await assert.rejects(service.movimiento(pedido.id,entrega,actor,true),e=>e.statusCode===409);
  // Tampoco puede eludirse el saldo con SQL directo.
  await assert.rejects(sequelize.transaction({transaction:outer,logging:false},tx=>rows(`UPDATE logistica.entregas_pedidos_broker
    SET estado='ENTREGADO',fecha_entrega=now(),recibido_por='Prueba',entregado_por=:uid,entrega_registrada_en=now()
    WHERE pedido_id=:id`,{uid:actor.id,id:pedido.id},tx)),/saldo pendiente/);
  await pay(69.99);
  await assert.rejects(service.movimiento(pedido.id,entrega,actor,true),e=>e.statusCode===409);
  await pay(0.01);
  const view=(await service.pedidos(actor)).find(item=>item.id===pedido.id);
  assert.equal(view.pago_completo_confirmado,true);
  assert.equal(Number(view.saldo_pendiente_confirmado_usd),0);
  const delivered=await service.movimiento(pedido.id,entrega,actor,true);
  assert.equal(delivered.estado,'ENTREGADO');assert.equal(delivered.entregado_por,actor.id);
  await assert.rejects(service.movimiento(pedido.id,entrega,actor,true),e=>e.statusCode===409);
  await assert.rejects(sequelize.transaction({transaction:outer,logging:false},tx=>rows(`UPDATE logistica.entregas_pedidos_broker
    SET recibido_por='Otra persona' WHERE pedido_id=:id`,{id:pedido.id},tx)),/no se pueden reescribir/);
  // Otro perfil no puede escribir sobre la asignación del pedido probado.
  const [otro]=await rows('SELECT id,usuario_id FROM personas.brokers WHERE id<>:id AND activo=true AND empresa_exportadora_is IS NOT NULL LIMIT 1',{id:broker.id});
  if(otro)await assert.rejects(service.movimiento(pedido.id,entrega,{id:otro.usuario_id,rol_principal:'BROKER'},true),e=>e.statusCode===404);
  else await assert.rejects(service.movimiento(randomUUID(),entrega,actor,true),e=>e.statusCode===404);
  console.log('Verificado en PostgreSQL: envío único, pagos fallidos excluidos, saldo de 0.01 bloqueado, entrega con pago total, auditoría y alcance.');
} catch (error) {console.error('Verificación fallida:',error.original?.message || error.message);process.exitCode=1;}
finally {if(outer && !outer.finished)await outer.rollback();await sequelize.close();}
