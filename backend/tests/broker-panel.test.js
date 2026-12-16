import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import BrokerPanelService from '../modules/brokers/BrokerPanelService.js';
import { createBrokerPanelRouter } from '../modules/brokers/BrokerPanelRouter.js';
import errorHandler from '../middleware/errorHandler.js';

const actor = { id:'usuario-broker',rol_principal:'BROKER' };
const profile = { id:'broker',empresa_id:'empresa',pais_operacion:'País' };
test('requiere perfil activo y vínculo de empresa; nunca usa el primer broker disponible', async () => {
  const calls=[];
  const db={query:async(sql,options)=>{calls.push({sql,options});return [[]];}};
  const service=new BrokerPanelService(db);
  await assert.rejects(service.perfil({id:actor.id,rol_principal:'COMPRADOR_INTERNACIONAL'}),e=>e.statusCode===403);
  assert.equal(calls.length,0);
  await assert.rejects(service.perfil(actor),/perfil de broker activo/);
  assert.equal(calls[0].options.replacements.uid,actor.id);
  assert.match(calls[0].sql,/usuario_id=:uid AND activo=true/);
  db.query=async()=>[[{...profile,empresa_id:null}]];
  await assert.rejects(service.perfil(actor),/vinculado a una empresa/);
});
test('pedidos y compradores se limitan al broker autenticado y a su empresa', async () => {
  const calls=[];
  const service=new BrokerPanelService({query:async(sql,options)=>{
    calls.push({sql,options});return sql.includes('FROM personas.brokers')?[[profile]]:[[]];
  }});
  for(const resource of ['pedidos','compradores']) {
    assert.deepEqual(await service[resource](actor),[]);
    const call=calls.at(-1);
    assert.match(call.sql,/cnt.broker_destino_id=:broker AND cnt.empresa_exportadora_id=:empresa/);
    assert.deepEqual(call.options.replacements,{broker:profile.id,empresa:profile.empresa_id});
    assert.doesNotMatch(call.sql,/hash_contrasena|datos_bancarios/);
  }
});
test('la consulta incluye candidatas visibles y conserva precio/stock solo en publicaciones oficiales', async () => {
  const service=new BrokerPanelService({}, {}, {listar:async()=>[
    {id:'propia',precio_kg_usd:'12.34',sacos_disponibles:3},
    {id:'ajena',precio_kg_usd:'99',sacos_disponibles:100},
  ]});
  service.preofertas=async(_actor,options)=>{assert.equal(options.incluirLibres,true);return [{id:'propia',estado:'OFERTA_PUBLICADA',nombre_finca:'La finca'},{id:'libre',estado:'OFERTA_LIBRE',alcance:'LIBRE'}];};
  assert.deepEqual(await service.ofertas(actor),[{id:'propia',estado:'OFERTA_PUBLICADA',nombre_finca:'La finca',precio_kg_usd:'12.34',sacos_disponibles:3,tipo_registro:'OFERTA_PUBLICADA'},{id:'libre',estado:'OFERTA_LIBRE',alcance:'LIBRE',tipo_registro:'PREOFERTA'}]);
});
test('las preofertas no presentan una catación parcial como resultado final', async () => {
  const rows=[{id:'pre',estado:'PENDIENTE_EVALUACION_LAB'}];
  let completed=1;
  const service=new BrokerPanelService({query:async(sql,options)=>{
    if(sql.includes('FROM personas.brokers'))return [[profile]];
    assert.equal(options.replacements.empresa,profile.empresa_id);
    assert.match(sql,/COALESCE\(p.empresa_aliada_asignada_id,c.empresa_exportadora_id\)=:empresa/);
    return [rows];
  }},{snapshots:async ids=>{assert.deepEqual(ids,['pre']);return [{id:'pre',catadores_total:2,catadores_completados:completed,resultado_catacion:84}];}});
  assert.equal((await service.preofertas(actor))[0].resultado_catacion,null);
  completed=2;
  assert.equal((await service.preofertas(actor))[0].resultado_catacion,84);
});
test('HTTP exige sesión y no permite sustituir la identidad con parámetros del navegador', async () => {
  const app=express();
  const auth=(req,res,next)=>{if(!req.headers.authorization)return res.sendStatus(401);req.user=actor;next();};
  const service=new BrokerPanelService({query:async()=>[[profile]]},{},{},{list:async(query,scope)=>{
    assert.deepEqual(query,{page:'2',limit:'10',empresa_exportadora_id:profile.empresa_id});
    assert.deepEqual(scope,{userId:actor.id,userRole:'BROKER'});
    return {data:[],meta:{page:2,totalPages:1}};
  }});
  app.use('/api/broker-panel',createBrokerPanelRouter(auth,service));app.use(errorHandler);
  await request(app).get('/api/broker-panel/contenedores').expect(401);
  await request(app).get('/api/broker-panel/contenedores?page=2&limit=10&empresa_exportadora_id=ajena&broker_destino_id=otro')
    .set('Authorization','test').expect(200);
});
