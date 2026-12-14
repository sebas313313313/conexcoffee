import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import BrokerEventosService from '../modules/brokers/BrokerEventosService.js';

let outer;
try {
  outer=await sequelize.transaction({logging:false});
  const rows=async(sql,replacements={},transaction=outer)=>(await sequelize.query(sql,{replacements,transaction,logging:false}))[0];
  const [broker]=await rows(`SELECT id,usuario_id FROM personas.brokers WHERE activo=true AND empresa_exportadora_is IS NOT NULL ORDER BY id LIMIT 1`);
  assert.ok(broker,'Se requiere un broker activo vinculado a una empresa para la prueba reversible');
  const db={query:(sql,options)=>sequelize.query(sql,{...options,transaction:options.transaction||outer,logging:false}),
    transaction:work=>sequelize.transaction({transaction:outer,logging:false},work)};
  const service=new BrokerEventosService(db),actor={id:broker.usuario_id,rol_principal:'BROKER'};
  const payload={tipo:'MESA_CATACION',titulo:'Verificación reversible '+randomUUID(),lugar:'Sala de prueba',direccion:'Dirección de prueba',
    ciudad:'Ciudad',pais:'País',fecha_inicio:new Date(Date.now()+3600000).toISOString(),fecha_fin:new Date(Date.now()+7200000).toISOString(),cupo:2};
  const mesa=await service.crear({...payload,broker_id:randomUUID(),estado:'FINALIZADO'},actor);
  assert.equal(mesa.broker_id,broker.id);assert.equal(mesa.estado,'PROGRAMADO');assert.equal(mesa.creado_por,actor.id);
  const contacto={nombre:'Asistente de prueba',correo:'contacto-'+randomUUID()+'@example.test',telefono:'+57 300 123 4567'};
  const primero=await service.registrar(mesa.id,contacto,actor);
  assert.equal(primero.estado,'INSCRITO');assert.equal(primero.registrado_por,actor.id);
  await assert.rejects(service.registrar(mesa.id,{nombre:'Duplicado',correo:contacto.correo.toUpperCase()},actor),e=>e.statusCode===409&&/correo o teléfono/.test(e.message));
  await assert.rejects(service.registrar(mesa.id,{nombre:'Duplicado por teléfono',telefono:'573001234567'},actor),e=>e.statusCode===409&&/correo o teléfono/.test(e.message));
  const segundo=await service.registrar(mesa.id,{nombre:'Segundo asistente',telefono:'3005556677'},actor);
  await assert.rejects(service.registrar(mesa.id,{nombre:'Sin cupo',telefono:'3008889900'},actor),e=>e.statusCode===409&&/cupo/.test(e.message));
  await assert.rejects(service.asistencia(mesa.id,primero.id,{estado:'ASISTIO'},actor),e=>e.statusCode===409);
  await service.asistencia(mesa.id,primero.id,{estado:'RETIRADO'},actor);
  const tercero=await service.registrar(mesa.id,{nombre:'Tercer asistente',telefono:'3008889900'},actor);
  await assert.rejects(service.asistencia(mesa.id,primero.id,{estado:'INSCRITO'},actor),e=>e.statusCode===409&&/cupo/.test(e.message));
  await service.asistencia(mesa.id,tercero.id,{estado:'RETIRADO'},actor);
  await service.asistencia(mesa.id,primero.id,{estado:'INSCRITO'},actor);
  // Simula el transcurso del horario solo en la transacción de prueba.
  await rows("UPDATE comunicacion.eventos_broker SET fecha_inicio=now()-interval '2 hours' WHERE id=:id",{id:mesa.id});
  await service.asistencia(mesa.id,primero.id,{estado:'ASISTIO'},actor);
  await service.asistencia(mesa.id,segundo.id,{estado:'NO_ASISTIO'},actor);
  const detalle=await service.detalle(mesa.id,actor);
  assert.equal(detalle.asistentes.length,3);assert.equal(detalle.asistentes.find(item=>item.id===primero.id).actualizado_por,actor.id);
  const agenda=(await service.listar(actor)).find(item=>item.id===mesa.id);
  assert.equal(agenda.participantes,2);assert.equal(agenda.asistentes_presentes,1);
  await rows("UPDATE comunicacion.eventos_broker SET fecha_fin=now()-interval '1 hour' WHERE id=:id",{id:mesa.id});
  assert.equal((await service.cerrar(mesa.id,{estado:'FINALIZADO'},actor)).estado,'FINALIZADO');
  await assert.rejects(service.asistencia(mesa.id,primero.id,{estado:'RETIRADO'},actor),e=>e.statusCode===409);
  await assert.rejects(service.registrar(mesa.id,{nombre:'Registro tardío',telefono:'3001112233'},actor),e=>e.statusCode===409);
  const evento=await service.crear({...payload,tipo:'EVENTO',cupo:null},actor);
  await service.registrar(evento.id,contacto,actor); // Mismo contacto, distinto evento: permitido.
  await assert.rejects(service.asistencia(evento.id,primero.id,{estado:'RETIRADO'},actor),e=>e.statusCode===404);
  assert.equal((await service.cerrar(evento.id,{estado:'CANCELADO'},actor)).estado,'CANCELADO');
  assert.equal((await service.detalle(evento.id,actor)).asistentes.length,1);
  const [otro]=await rows('SELECT usuario_id FROM personas.brokers WHERE id<>:id AND activo=true AND empresa_exportadora_is IS NOT NULL LIMIT 1',{id:broker.id});
  if(otro) {
    const ajeno={id:otro.usuario_id,rol_principal:'BROKER'};
    await assert.rejects(service.detalle(mesa.id,ajeno),e=>e.statusCode===404);
    await assert.rejects(service.registrar(evento.id,contacto,ajeno),e=>e.statusCode===404);
    assert.ok((await service.listar(ajeno)).every(item=>item.id!==mesa.id&&item.id!==evento.id));
  }
  console.log('PostgreSQL verificado: ambos tipos de actividad, asistentes externos, duplicados, cupos, retiro, asistencia, cierre y aislamiento del broker. Datos de prueba revertidos.');
} catch(error) {console.error('Verificación fallida:',error.original?.message||error.message);process.exitCode=1;}
finally {if(outer && !outer.finished)await outer.rollback();await sequelize.close();}
