import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import BrokerEventosService from '../modules/brokers/BrokerEventosService.js';
import {eventoInput,asistenteInput,estadoAsistenteInput} from '../modules/brokers/eventosInput.js';
import {createBrokerPanelRouter} from '../modules/brokers/BrokerPanelRouter.js';
import requestInput from '../middleware/requestInput.js';
import errorHandler from '../middleware/errorHandler.js';

const id='11111111-1111-4111-8111-111111111111',aid='22222222-2222-4222-8222-222222222222';
const actor={id,rol_principal:'BROKER'},perfil={id,empresa_id:aid};
const future=new Date(Date.now()+3600000).toISOString(),end=new Date(Date.now()+7200000).toISOString();
const event={tipo:'MESA_CATACION',titulo:'Mesa para tostadores',descripcion:'',lugar:'Sala',direccion:'Dirección de prueba',ciudad:'Ciudad',pais:'País',fecha_inicio:future,fecha_fin:end,cupo:2};
const attendee={nombre:'Contacto externo',empresa:null,correo:'CONTACTO@example.test',telefono:null,observaciones:''};
const invalid=e=>e.statusCode===422;

test('DTO selecciona campos explícitos, conserva cupo null y normaliza correo sin aceptar auditoría ni propietario',()=>{
  const dto=eventoInput({...event,cupo:null,estado:'FINALIZADO',broker_id:aid,creado_por:aid});
  assert.equal(dto.cupo,null);assert.equal(dto.estado,undefined);assert.equal(dto.broker_id,undefined);assert.equal(dto.creado_por,undefined);
  const contact=asistenteInput({...attendee,estado:'ASISTIO',registrado_por:aid,evento_id:aid});
  assert.equal(contact.correo,'contacto@example.test');assert.equal(contact.estado,undefined);assert.equal(contact.evento_id,undefined);
});
test('valida tipo, fechas, cupo entero, contactos y estados de asistencia',()=>{
  for(const cupo of [0,-1,1.5,'2',10001])assert.throws(()=>eventoInput({...event,cupo}),invalid);
  assert.throws(()=>eventoInput({...event,tipo:'LABORATORIO'}),invalid);
  assert.throws(()=>eventoInput({...event,fecha_fin:future}),invalid);
  assert.throws(()=>eventoInput({...event,fecha_inicio:'2000-01-01T12:00:00Z'}),invalid);
  assert.throws(()=>asistenteInput({...attendee,correo:null}),/correo o teléfono/);
  assert.throws(()=>asistenteInput({...attendee,correo:'inválido'}),invalid);
  assert.throws(()=>asistenteInput({...attendee,correo:null,telefono:'------'}),invalid);
  assert.throws(()=>estadoAsistenteInput({estado:'LO_QUE_SEA'}),invalid);
});
function setup({estado='PROGRAMADO',cupo=2,total=0,visible=true,started=false,ended=false,asistenteEstado='INSCRITO'}={}) {
  const calls=[],transaction={};
  const db={transaction:async work=>work(transaction),query:async(sql,options)=>{
    calls.push({sql,options});
    if(sql.includes('FROM personas.brokers'))return [[perfil]];
    if(sql.startsWith('SELECT e.* FROM comunicacion.eventos_broker e')) {
      assert.match(sql,/e.broker_id=:broker AND e.empresa_id=:empresa/);
      assert.equal(options.replacements.broker,perfil.id);
      return [visible?[{...event,id,estado,cupo,fecha_inicio:started?new Date(Date.now()-7200000):future,fecha_fin:ended?new Date(Date.now()-3600000):end}]:[]];
    }
    if(sql.startsWith('SELECT count'))return [[{total}]];
    if(sql.startsWith('SELECT * FROM comunicacion.asistentes'))return [[{id:aid,estado:asistenteEstado}]];
    if(sql.startsWith('INSERT')||sql.startsWith('UPDATE'))return [[{id,estado:options.replacements.estado||'INSCRITO'}]];
    return [[]];
  }};
  return {service:new BrokerEventosService(db),calls};
}
test('exige rol y perfil activo; el detalle nunca cruza el broker o la empresa',async()=>{
  const {service,calls}=setup();
  await assert.rejects(service.detalle(id,{...actor,rol_principal:'EMPRESA'}),e=>e.statusCode===403);
  assert.equal(calls.length,0);
  await assert.rejects(setup({visible:false}).service.detalle(id,actor),e=>e.statusCode===404);
  await assert.rejects(service.detalle('no-es-uuid',actor),invalid);
});
test('creación usa propietario y auditoría de sesión, SQL enlazado y estado por defecto',async()=>{
  const {service,calls}=setup();
  await service.crear({...event,broker_id:aid,estado:'FINALIZADO'},actor);
  const insert=calls.at(-1);
  assert.equal(insert.options.replacements.broker,perfil.id);assert.equal(insert.options.replacements.usuario,actor.id);
  assert.ok(insert.options.transaction);assert.match(insert.sql,/:titulo/);
  assert.equal(insert.options.replacements.estado,undefined);
});
test('registro serializa el cupo con bloqueo del evento y rechaza cupo lleno o inscripciones cerradas',async()=>{
  const {service,calls}=setup();await service.registrar(id,attendee,actor);
  assert.match(calls.find(call=>call.sql.startsWith('SELECT e.*')).sql,/FOR UPDATE/);
  assert.equal(calls.at(-1).options.replacements.usuario,actor.id);
  await assert.rejects(setup({total:2}).service.registrar(id,attendee,actor),e=>e.statusCode===409);
  for(const args of [{estado:'CANCELADO'},{estado:'FINALIZADO'},{ended:true}])
    await assert.rejects(setup(args).service.registrar(id,attendee,actor),e=>e.statusCode===409);
});
test('asistencia requiere que haya comenzado y no permite reactivar retirados por encima del cupo',async()=>{
  await assert.rejects(setup().service.asistencia(id,aid,{estado:'ASISTIO'},actor),/inicio del evento/);
  await assert.rejects(setup({started:true,asistenteEstado:'RETIRADO',total:2}).service.asistencia(id,aid,{estado:'ASISTIO'},actor),/cupo/);
  await assert.rejects(setup({estado:'FINALIZADO'}).service.asistencia(id,aid,{estado:'RETIRADO'},actor),/ya no se puede modificar/);
  const {service,calls}=setup({started:true});
  await service.asistencia(id,aid,{estado:'ASISTIO',actualizado_por:aid},actor);
  assert.equal(calls.at(-1).options.replacements.usuario,actor.id);
  assert.match(calls.at(-1).sql,/evento_id=:id/);
});
test('cierre conserva el evento, exige fin de horario y asistencia resuelta para finalizar',async()=>{
  await assert.rejects(setup().service.cerrar(id,{estado:'FINALIZADO'},actor),/hora de fin/);
  await assert.rejects(setup({ended:true,total:1}).service.cerrar(id,{estado:'FINALIZADO'},actor),/todos los inscritos/);
  const {service}=setup({ended:true});assert.equal((await service.cerrar(id,{estado:'FINALIZADO'},actor)).estado,'FINALIZADO');
  assert.equal((await setup().service.cerrar(id,{estado:'CANCELADO'},actor)).estado,'CANCELADO');
});
test('HTTP autentica las seis rutas y descarta identidades, estados iniciales y campos de auditoría',async()=>{
  const auth=(req,res,next)=>{if(!req.headers.authorization)return res.sendStatus(401);req.user=actor;next();};
  const seen=[];
  const eventos={};
  for(const method of ['listar','crear','detalle','registrar','asistencia','cerrar'])eventos[method]=async(...args)=>{seen.push({method,args});return method==='listar'?[]:{id};};
  const app=express();app.use(express.json(),requestInput);app.use('/api/broker-panel',createBrokerPanelRouter(auth,{},{},{},eventos));app.use(errorHandler);
  const cases=[['get','/eventos',null,200],['post','/eventos',event,201],['get',`/eventos/${id}`,null,200],
    ['post',`/eventos/${id}/asistentes`,attendee,201],['patch',`/eventos/${id}/asistentes/${aid}`,{estado:'ASISTIO'},200],['patch',`/eventos/${id}/cierre`,{estado:'CANCELADO'},200]];
  for(const [method,path,body,status] of cases) {
    await request(app)[method]('/api/broker-panel'+path).expect(401);
    let req=request(app)[method]('/api/broker-panel'+path).set('Authorization','prueba');
    if(body)req=req.send({...body,broker_id:aid,empresa_id:aid,creado_por:aid});
    await req.expect(status);
    const call=seen.at(-1);assert.equal(call.args.at(-1),actor);
    if(body){const input=call.args.at(-2);assert.equal(input.broker_id,undefined);assert.equal(input.creado_por,undefined);assert.equal(input.empresa_id,undefined);}
  }
});
