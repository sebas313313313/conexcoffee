import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import BrokerPanelService from '../modules/brokers/BrokerPanelService.js';
import BrokerMuestrasService from '../modules/brokers/BrokerMuestrasService.js';
import { bolsaBrokerFixture } from './fixtures-bolsa-broker.js';

sequelize.options.logging=false;
const outer=await sequelize.transaction();
const db={query:(sql,options)=>sequelize.query(sql,{...options,transaction:options?.transaction || outer}),
  transaction:work=>sequelize.transaction({transaction:outer},work)};
try {
  const [profiles]=await db.query(`SELECT b.usuario_id,b.id,b.empresa_exportadora_is AS empresa,
    (SELECT p.id FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
      WHERE COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=b.empresa_exportadora_is LIMIT 1) AS pre
    FROM personas.brokers b WHERE b.activo=true AND b.empresa_exportadora_is IS NOT NULL ORDER BY b.id LIMIT 2`);
  assert.ok(profiles[0]?.pre,'Se necesita un broker activo con café de su empresa');
  const profile=profiles[0],actor={id:profile.usuario_id,rol_principal:'BROKER'};
  const service=new BrokerMuestrasService(db,new BrokerPanelService(db));
  const prefix='TEST-'+randomUUID(),now=Date.now();
  const firstBag=await bolsaBrokerFixture({db,transaction:outer,profile,service,reference:prefix+'-ORIGEN'});
  const secondBag=await bolsaBrokerFixture({db,transaction:outer,profile,service,reference:prefix+'-OTRO'});
  const receipt={codigo_qr:firstBag.codigo_qr,peso_recibido_gramos:99999,preoferta_id:randomUUID()};
  const bank=await service.recibir(receipt,actor);
  const second=await service.recibir({codigo_qr:secondBag.codigo_qr},actor);
  assert.equal(bank.peso_recibido_gramos,5000);assert.equal(second.peso_recibido_gramos,5000);
  await assert.rejects(service.recibir(receipt,actor),e=>e.statusCode===409);
  const receptionDate=new Date(now-7200000).toISOString(),sendDate=new Date(Date.now()+25).toISOString(),deliveryDate=new Date(Date.now()+1000).toISOString();
  const dispatch={destinatario:{nombre:'Contacto de prueba reversible',correo:'prueba@example.test',pais:'País de prueba',ciudad:'Ciudad de prueba',direccion:'Dirección de prueba'},
    items:[{banco_id:bank.id,cantidad_paquetes:2,peso_paquete_gramos:150},{banco_id:second.id,cantidad_paquetes:3,peso_paquete_gramos:130}],
    empresa_courier:'Mensajería de prueba',numero_guia_rastreo:prefix+'-ENVIO',fecha_envio:sendDate};
  const shipment=await service.enviar(dispatch,actor);
  const balances=await service.banco(actor);
  assert.equal(balances.find(row=>row.id===bank.id).saldo_gramos,4700);
  assert.equal(balances.find(row=>row.id===second.id).saldo_gramos,4610);
  await assert.rejects(service.enviar({...dispatch,numero_guia_rastreo:prefix+'-EXCESO',items:[{banco_id:second.id,cantidad_paquetes:100,peso_paquete_gramos:150}]},actor),e=>e.statusCode===409);
  await assert.rejects(service.enviar(dispatch,actor),e=>e.name==='SequelizeUniqueConstraintError');
  // El trigger protege el saldo incluso ante una escritura que omite el servicio.
  await assert.rejects(db.transaction(transaction=>db.query(`INSERT INTO logistica.despacho_muestras_items
    (despacho_id,banco_id,cantidad_paquetes,peso_paquete_gramos) VALUES(:envio,:banco,1000,150)`,
    {transaction,replacements:{envio:shipment.id,banco:bank.id}})),/saldo/);
  if(profiles[1]) {
    const other={id:profiles[1].usuario_id,rol_principal:'BROKER'};
    assert.ok(!(await service.banco(other)).some(row=>row.id===bank.id));
    await assert.rejects(service.enviar({...dispatch,numero_guia_rastreo:prefix+'-AJENO'},other),e=>e.statusCode===403);
    await assert.rejects(service.entregar(shipment.id,{fecha_entrega:deliveryDate,recibido_por:'Persona'},other),e=>e.statusCode===404);
    const otherBag=await bolsaBrokerFixture({db,transaction:outer,profile:profiles[1],service,reference:prefix+'-DESTINATARIO'});
    await assert.rejects(service.recibir({codigo_qr:otherBag.codigo_qr},actor),e=>e.statusCode===404);
  }
  await assert.rejects(service.entregar(shipment.id,{fecha_entrega:receptionDate,recibido_por:'Persona'},actor),e=>e.statusCode===422);
  await service.entregar(shipment.id,{fecha_entrega:deliveryDate,recibido_por:'Persona que recibió',observaciones:'Entrega de prueba'},actor);
  await assert.rejects(service.entregar(shipment.id,{fecha_entrega:deliveryDate,recibido_por:'Otro nombre'},actor),e=>e.statusCode===409);
  const final=(await service.envios(actor)).find(row=>row.id===shipment.id);
  assert.equal(final.estado,'ENTREGADO');assert.equal(final.recibido_por,'Persona que recibió');
  assert.ok(final.entrega_registrada_en);assert.equal(final.items.length,2);assert.equal(final.comprador_id,null);
  assert.equal((await service.banco(actor)).find(row=>row.id===bank.id).saldo_gramos,4700,'La entrega no descuenta stock por segunda vez');
  const [audit]=await db.query('SELECT recibido_por_usuario_id FROM logistica.banco_muestras_broker WHERE id=:id',{replacements:{id:bank.id}});
  assert.equal(audit[0].recibido_por_usuario_id,actor.id);
  console.log('PostgreSQL: despacho de origen y recepción por QR con destinatario, café y peso verificados; envío, saldo, entrega y rechazos de reutilización/otro broker correctos. Todo se revierte.');
} finally {await outer.rollback();await sequelize.close();}
