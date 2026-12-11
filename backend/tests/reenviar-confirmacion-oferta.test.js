import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import Service from '../modules/ofertas_productores_externos/OfertasExternasService.js';
import router, { ofertasExternasService } from '../modules/ofertas_productores_externos/OfertasExternasRouter.js';
import errorHandler from '../middleware/errorHandler.js';

test('reenviar exige verificar captcha antes de consultar o modificar una oferta',async()=>{
  const service = new Service({ transaction:()=>assert.fail('No acceder a la oferta sin captcha') },async()=>assert.fail('No enviar correo'),async()=>{throw new Error('Captcha inválido');});
  await assert.rejects(service.resendConfirmation({correo_electronico:'prueba@example.com'}),/Captcha inválido/);
});

test('una solicitud sin oferta pendiente no envía correos ni devuelve tokens',async()=>{
  let lookedUp;
  const service = new Service({ transaction:work=>work('tx'), pendingProducerByEmail:async correo=>{lookedUp=correo;return null;} },async()=>assert.fail('No enviar correo sin solicitud pendiente'),async()=>{});
  assert.equal(await service.resendConfirmation({correo_electronico:'  PRUEBA@EXAMPLE.COM  '}),undefined);
  assert.equal(lookedUp,'prueba@example.com');
});

test('el endpoint público valida el correo y responde sin revelar si existe una oferta',async t=>{
  let calls=0;
  t.mock.method(ofertasExternasService,'resendConfirmation',async data=>{calls++;assert.equal(data.correo_electronico,'prueba@example.com');});
  const app=express();app.use(express.json());app.use('/api/ofertas-productores-externos',router);app.use(errorHandler);
  const path='/api/ofertas-productores-externos/reenviar-confirmacion';
  assert.equal((await request(app).post(path).send({correo_electronico:'no-es-correo'})).status,422);
  assert.equal(calls,0);
  const result=await request(app).post(path).send({correo_electronico:'PRUEBA@EXAMPLE.COM'});
  assert.equal(result.status,200);assert.match(result.body.data.mensaje,/Si el correo tiene una oferta pendiente/);
  assert.equal(result.body.data.token,undefined);assert.equal(result.body.data.id,undefined);assert.equal(calls,1);
});
