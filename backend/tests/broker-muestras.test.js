import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import BrokerMuestrasService from '../modules/brokers/BrokerMuestrasService.js';
import BrokerPanelService from '../modules/brokers/BrokerPanelService.js';
import { receptionInput,originDispatchInput,dispatchInput,validateMuestraDate } from '../modules/brokers/muestrasInput.js';
import { createBrokerPanelRouter } from '../modules/brokers/BrokerPanelRouter.js';
import requestInput from '../middleware/requestInput.js';
import errorHandler from '../middleware/errorHandler.js';

const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const actor={id,rol_principal:'BROKER'},profile={id,empresa_id:other};
const transaction={},past=new Date(Date.now()-3600000).toISOString(),earlier=new Date(Date.now()-7200000).toISOString();
const receipt={codigo_qr:id};
const dispatch={destinatario:{nombre:'Destinatario de prueba',telefono:'3000000000',pais:'Colombia',ciudad:'Bogotá',direccion:'Dirección de prueba'},
  items:[{banco_id:id,cantidad_paquetes:2,peso_paquete_gramos:150}],empresa_courier:'Mensajería',numero_guia_rastreo:'GUIA-ENVIO',fecha_envio:past};
const invalid=error=>error.statusCode===422;
test('recepción exige solo QR y valida paquetes de 130–150 g sin permitir campos internos',()=>{
  const payload=receptionInput({...receipt,broker_id:other,peso_enviado_gramos:999,estado:'ENTREGADO'});
  assert.equal(payload.broker_id,undefined);assert.equal(payload.estado,undefined);
  assert.equal(payload.peso_recibido_gramos,undefined);
  assert.throws(()=>receptionInput({preoferta_id:id,peso_recibido_gramos:5000}),invalid);
  for(const weight of [129,151,130.5,'150'])assert.throws(()=>dispatchInput({...dispatch,items:[{...dispatch.items[0],peso_paquete_gramos:weight}]}),invalid);
  assert.throws(()=>dispatchInput({...dispatch,items:[dispatch.items[0],dispatch.items[0]]}),invalid);
  assert.throws(()=>dispatchInput({...dispatch,destinatario:{...dispatch.destinatario,telefono:''}}),/correo o teléfono/);
  assert.throws(()=>validateMuestraDate(new Date(Date.now()+86400000).toISOString(),'la fecha'),invalid);
  assert.throws(()=>validateMuestraDate(earlier,'la fecha',past),invalid);
});
test('el QR identifica el envío autorizado y el peso/fecha se toman del servidor',async()=>{
  const calls=[];let received=false,allowed=true;
  const db={transaction:async work=>work(transaction),query:async(sql,options)=>{
    calls.push({sql,options});assert.equal(options.transaction,transaction);
    if(sql.includes('FROM logistica.envios_granel_broker e')) {
      assert.match(sql,/e.broker_id=:broker AND e.empresa_id=:empresa/);
      assert.equal(options.replacements.token,id);
      return [allowed?[{id,precinto_id:other,preoferta_id:id,peso_gramos:5000,numero_guia_rastreo:'GUIA-REAL',empresa_courier:'Courier',fecha_despacho:earlier,
        tipo_precinto:'MUESTRA',muestra_destino:'COMERCIAL',estado_precinto:'VINCULADO_A_MUESTRA',recibido_en:received?past:null}]:[]];
    }
    if(sql.startsWith('INSERT')) {
      assert.equal(options.replacements.broker,profile.id);assert.equal(options.replacements.usuario,actor.id);
      assert.equal(options.replacements.peso,5000);assert.match(sql,/clock_timestamp\(\)/);
      return [[{id,codigo:'BM-REAL',fecha_recepcion:past}]];
    }
    received=true;return [[]];
  }};
  const service=new BrokerMuestrasService(db,{perfil:async()=>profile});
  assert.equal((await service.recibir({...receipt,broker_id:'ajeno',peso_recibido_gramos:9999,fecha_recepcion:earlier},actor)).id,id);
  await assert.rejects(service.recibir(receipt,actor),e=>e.statusCode===409);
  allowed=false;await assert.rejects(service.recibir(receipt,actor),e=>e.statusCode===404);
  assert.equal(calls.filter(call=>call.sql.startsWith('INSERT')).length,1);
  await assert.rejects(service.recibir({codigo_qr:'PX-'+id},actor),invalid);
});
test('bloquea el banco antes de descontar y rechaza un envío con saldo insuficiente antes de insertar',async()=>{
  const calls=[];
  let used=4800;
  const db={transaction:async work=>work(transaction),query:async(sql,options)=>{
    calls.push({sql,options});
    if(sql.includes('FROM logistica.banco_muestras_broker')) {
      assert.match(sql,/ORDER BY id FOR UPDATE/);assert.deepEqual(options.replacements.ids,[id]);
      assert.equal(options.replacements.broker,profile.id);return [[{id,peso_recibido_gramos:5000,fecha_recepcion:earlier}]];
    }
    if(sql.startsWith('SELECT banco_id'))return [[{banco_id:id,utilizado:used}]];
    if(sql.includes('INSERT INTO logistica.despachos_muestras_broker')) {
      assert.equal(options.replacements.comprador,null);assert.equal(options.replacements.nombre,dispatch.destinatario.nombre);
      return [[{id,codigo:'EM-REAL',estado:'ENVIADO'}]];
    }
    return [[]];
  }};
  const service=new BrokerMuestrasService(db,{perfil:async()=>profile});
  await assert.rejects(service.enviar(dispatch,actor),e=>e.statusCode===409);
  assert.equal(calls.some(call=>call.sql.startsWith('INSERT')),false);
  used=4500;assert.equal((await service.enviar(dispatch,actor)).estado,'ENVIADO');
  assert.equal(calls.filter(call=>call.sql.includes('INSERT INTO logistica.despacho_muestras_items')).length,1);
});
test('no despacha bancos ajenos, no vincula compradores ajenos y no cambia una entrega ya registrada',async()=>{
  const db={transaction:async work=>work(transaction),query:async()=>[[]]};
  const service=new BrokerMuestrasService(db,{perfil:async()=>profile});
  await assert.rejects(service.enviar(dispatch,actor),e=>e.statusCode===403);
  await assert.rejects(service.enviar({...dispatch,destinatario:{...dispatch.destinatario,comprador_id:other}},actor),e=>e.statusCode===403);
  const payload={fecha_entrega:past,recibido_por:'Persona que recibió'};
  await assert.rejects(service.entregar(id,payload,actor),e=>e.statusCode===404);
  db.query=async()=>[[{id,estado:'ENTREGADO',fecha_envio:earlier}]];
  await assert.rejects(service.entregar(id,payload,actor),e=>e.statusCode===409);
});
test('HTTP requiere sesión y aplica contratos a las tres operaciones de muestras',async()=>{
  const app=express();app.use(express.json());app.use(requestInput);
  const received=[];
  const muestras={recibir:async(body,user)=>{received.push(body);assert.equal(user,actor);return {id};},
    enviar:async(body)=>{received.push(body);return {id};},entregar:async(key,body)=>{assert.equal(key,id);received.push(body);return {id};}};
  const auth=(req,res,next)=>{if(!req.headers.authorization)return res.sendStatus(401);req.user=actor;next();};
  app.use('/api/broker-panel',createBrokerPanelRouter(auth,{},muestras));app.use(errorHandler);
  await request(app).post('/api/broker-panel/muestras/recepciones').send(receipt).expect(401);
  for(const [path,body] of [['recepciones',receipt],['envios',dispatch],['envios/'+id+'/entrega',{fecha_entrega:past,recibido_por:'Persona'}]]) {
    await request(app).post('/api/broker-panel/muestras/'+path).set('Authorization','test').send({...body,broker_id:'ajeno',estado:'ENTREGADO'}).expect(path.endsWith('entrega')?200:201);
    assert.equal(received.at(-1).broker_id,undefined);assert.equal(received.at(-1).estado,undefined);
  }
});
test('el servicio rechaza otros roles antes de consultar el inventario',async()=>{
  const db={transaction:async work=>work(transaction),query:async()=>assert.fail('No consultar la base')};
  const service=new BrokerMuestrasService(db,new BrokerPanelService(db));
  await assert.rejects(service.banco({...actor,rol_principal:'COMPRADOR_INTERNACIONAL'}),e=>e.statusCode===403);
  await assert.rejects(service.recibir(receipt,{...actor,rol_principal:'COMPRADOR_INTERNACIONAL'}),e=>e.statusCode===403);
});
