import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { WebPushService } from '../services/WebPushService.js';
import { createWebPushRouter, validSubscription } from '../modules/webpush-router.js';
import errorHandler from '../middleware/errorHandler.js';

const key=createECDH('prime256v1');key.generateKeys();
const env={VAPID_PUBLIC_KEY:key.getPublicKey().toString('base64url'),VAPID_PRIVATE_KEY:key.getPrivateKey().toString('base64url'),VAPID_EMAIL:'mailto:push@example.test'};
const sub={endpoint:'https://push.example.test/browser',keys:{p256dh:key.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
test('valida las claves VAPID y las claves reales de una suscripción',()=>{
 assert.equal(new WebPushService({}, {setVapidDetails(){}},env).configured,true);
 assert.equal(new WebPushService({}, {setVapidDetails(){}},{...env,VAPID_PUBLIC_KEY:'invalida'}).configured,false);
 assert.equal(validSubscription(sub),true);
 for(const input of [{...sub,endpoint:'http://localhost/test'},{...sub,keys:{p256dh:'invalida',auth:'x'}},{...sub,endpoint:'https://user:pass@push.example.test/test'}])assert.equal(validSubscription(input),false);
});
test('el evento se encola en la transacción del negocio y conserva destinatarios y clave de deduplicación',async()=>{
 let query;
 const transaction={};
 const service=new WebPushService({query:async(sql,options)=>{query={sql,options};return [[]];}},{setVapidDetails(){}},env);
 await service.enqueue('CATADOR','pre',{transaction,targetIds:['catador'],eventKey:'catacion-unica'});
 assert.equal(query.options.transaction,transaction);
 assert.deepEqual(query.options.replacements.targetIds,['catador']);
 assert.equal(query.options.replacements.eventKey,'catacion-unica');
 assert.match(query.sql,/ON CONFLICT\(evento,endpoint\) DO NOTHING/);
 assert.match(query.sql,/s.usuario_id=u.id/);
});
test('la cola marca entregas, limpia suscripciones vencidas y reintenta fallos transitorios',async()=>{
 for(const status of [null,410,503]){
  const calls=[];
  const service=new WebPushService({query:async(sql,options)=>{
   calls.push({sql,options});
   return sql.startsWith('SELECT q.')?[[{id:'job',endpoint:sub.endpoint,usuario_id:'own',p256dh:sub.keys.p256dh,auth:sub.keys.auth,payload:{title:'Prueba'},intentos:0}]]:[[]];
  }},{setVapidDetails(){},sendNotification:async(_subscription,_payload,options)=>{
   assert.equal(options.timeout,8000);if(status)throw {statusCode:status};
  }},env);
  assert.equal(await service.sendOne({}),true);
  assert.match(calls[1].sql,status===410?/DELETE FROM acceso.suscripciones/:status===503?/proximo_intento/:/enviado_en=now/);
  if(status===503){assert.equal(calls[1].options.replacements.attempts,1);assert.equal(calls[1].options.replacements.exhausted,false);}
 }
});
test('sin suscripciones no intenta enviar y el procesador no ejecuta dos lotes a la vez',async()=>{
 let sent=0;
 const service=new WebPushService({query:async()=>[[]]},{setVapidDetails(){},sendNotification:async()=>sent++},env);
 assert.equal(await service.sendOne({}),false);assert.equal(sent,0);
 service.running=true;await service.drain();assert.equal(sent,0);
});
test('HTTP autentica las suscripciones, ata la prueba a la cuenta actual y no acepta otro destinatario',async()=>{
 const records=[];
 const db={query:async(sql,options)=>{records.push({sql,options});return sql.startsWith('SELECT 1')?[[{ok:1}]]:[[]];},transaction:async work=>work({})};
 const service={configured:true,publicKey:env.VAPID_PUBLIC_KEY,db,queueTest:async(uid,endpoint)=>{assert.equal(uid,'own');assert.equal(endpoint,sub.endpoint);return 1;}};
 const auth=(req,res,next)=>{if(req.headers.authorization!=='test')return res.sendStatus(401);req.userId='own';next();};
 const app=express();app.use(express.json());app.use('/api/web-push',createWebPushRouter(auth,service));app.use(errorHandler);
 await request(app).get('/api/web-push/public-key').expect(401);
 await request(app).post('/api/web-push/subscription').set('Authorization','test').send({subscription:sub,usuario_id:'otro'}).expect(200);
 assert.equal(records.at(-1).options.replacements.userId,'own');
 await request(app).get('/api/web-push/subscription').query({endpoint:sub.endpoint}).set('Authorization','test').expect(200);
 assert.equal(records.at(-1).options.replacements.uid,'own');
 await request(app).post('/api/web-push/test').set('Authorization','test').send({endpoint:sub.endpoint,usuario_id:'otro'}).expect(200);
 await request(app).post('/api/web-push/subscription').set('Authorization','test').send({subscription:{endpoint:'invalido'}}).expect(422);
});
