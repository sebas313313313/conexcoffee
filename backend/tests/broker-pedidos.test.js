import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import BrokerPedidosService, { pedidoMovimientoInput } from '../modules/brokers/BrokerPedidosService.js';
import { createBrokerPanelRouter } from '../modules/brokers/BrokerPanelRouter.js';
import requestInput from '../middleware/requestInput.js';
import errorHandler from '../middleware/errorHandler.js';

const id='11111111-1111-4111-8111-111111111111';
const actor={id,rol_principal:'BROKER'}, profile={id,empresa_id:id};
const past=new Date(Date.now()-3600000).toISOString();
const envio={empresa_courier:'Mensajería',numero_guia_rastreo:'GUIA-123',destinatario:'Comprador',
  direccion_entrega:'Calle de prueba 123',ciudad:'Ciudad',pais:'País',fecha_envio:past};
const entrega={fecha_entrega:new Date().toISOString(),recibido_por:'Quien recibe'};
function setup({estado='ANTICIPO_PAGADO_RESERVADO',shipment=null,paid=false,visible=true}={}) {
  const calls=[],tx={};
  const db={transaction:async work=>work(tx),query:async(sql,options)=>{
    calls.push({sql,options});assert.equal(options.transaction,tx);
    if(sql.includes('FROM personas.brokers'))return [[profile]];
    if(sql.includes('FROM finanzas.pedidos_internacionales ped')) {
      assert.match(sql,/cnt.broker_destino_id=:broker AND cnt.empresa_exportadora_id=:empresa/);
      assert.match(sql,/FOR UPDATE OF ped,cnt/);
      return [visible?[{id,estado,monto_total_usd:'100.00',fecha_pedido:new Date(Date.now()-86400000)}]:[]];
    }
    if(sql.startsWith('SELECT * FROM logistica.entregas'))return [[...(shipment?[shipment]:[])]];
    if(sql.includes('FROM finanzas.transacciones_pagos')) {
      assert.match(sql,/estado_pago='EXITOSO' AND monto_usd>0/);
      return [[{completo:paid}]];
    }
    if(sql.startsWith('INSERT')||sql.startsWith('UPDATE'))return [[{id,estado:sql.startsWith('INSERT')?'ENVIADO':'ENTREGADO'}]];
    throw Error('Consulta inesperada');
  }};
  return {service:new BrokerPedidosService(db),calls};
}
test('selecciona campos editables y valida longitudes, fechas y tipos',()=>{
  const dto=pedidoMovimientoInput({...envio,estado:'ENTREGADO',broker_id:id,monto_total_usd:0});
  assert.equal(dto.estado,undefined);assert.equal(dto.broker_id,undefined);assert.equal(dto.monto_total_usd,undefined);
  assert.throws(()=>pedidoMovimientoInput({...envio,numero_guia_rastreo:' '}),e=>e.statusCode===422);
  assert.throws(()=>pedidoMovimientoInput({...entrega,recibido_por:{codigo:'x'}},true),e=>e.statusCode===422);
});
test('registra envío con auditoría del actor y no permite duplicarlo',async()=>{
  const {service,calls}=setup();
  assert.equal((await service.movimiento(id,envio,actor)).estado,'ENVIADO');
  assert.equal(calls.at(-1).options.replacements.usuario,actor.id);
  assert.match(calls.at(-1).sql,/enviado_por/);
  await assert.rejects(setup({shipment:{estado:'ENVIADO'}}).service.movimiento(id,envio,actor),e=>e.statusCode===409);
});
test('solo el broker asignado puede escribir; rechaza otros roles y pedidos ajenos',async()=>{
  await assert.rejects(setup().service.movimiento(id,envio,{...actor,rol_principal:'EMPRESA'}),e=>e.statusCode===403);
  await assert.rejects(setup({visible:false}).service.movimiento(id,envio,actor),e=>e.statusCode===404);
  await assert.rejects(setup().service.movimiento('otro',envio,actor),e=>e.statusCode===422);
});
test('impide entregar con anticipo, pagos faltantes o solo el estado marcado como pagado',async()=>{
  for(const estado of ['ANTICIPO_PAGADO_RESERVADO','PENDIENTE_SALDO_70','PAGADO_TOTAL_AUTORIZADO']) {
    const {service,calls}=setup({estado,shipment:{estado:'ENVIADO',fecha_envio:past}});
    await assert.rejects(service.movimiento(id,entrega,actor,true),e=>e.statusCode===409 && /saldo/.test(e.message));
    assert.ok(calls.every(call=>!call.sql.startsWith('UPDATE')));
  }
});
test('pago completo permite entregar una sola vez, después del envío y con fecha válida',async()=>{
  const {service,calls}=setup({paid:true,shipment:{estado:'ENVIADO',fecha_envio:past}});
  assert.equal((await service.movimiento(id,entrega,actor,true)).estado,'ENTREGADO');
  assert.equal(calls.at(-1).options.replacements.usuario,actor.id);
  await assert.rejects(setup({paid:true}).service.movimiento(id,entrega,actor,true),/Primero registra/);
  await assert.rejects(setup({paid:true,shipment:{estado:'ENTREGADO'}}).service.movimiento(id,entrega,actor,true),/ya fue registrada/);
  await assert.rejects(service.movimiento(id,{...entrega,fecha_entrega:new Date(Date.now()-86400000).toISOString()},actor,true),e=>e.statusCode===422);
  await assert.rejects(service.movimiento(id,{...entrega,fecha_entrega:new Date(Date.now()+86400000).toISOString()},actor,true),e=>e.statusCode===422);
});
test('no despacha ni entrega pedidos cancelados, reembolsados o sustituidos',async()=>{
  for(const estado of ['CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO']) {
    const {service}=setup({estado,paid:true,shipment:{estado:'ENVIADO',fecha_envio:past}});
    await assert.rejects(service.movimiento(id,envio,actor),e=>e.statusCode===409);
    await assert.rejects(service.movimiento(id,entrega,actor,true),e=>e.statusCode===409);
  }
});
test('HTTP aplica contratos de entrada y no acepta estado, pago ni identidad del navegador',async()=>{
  const app=express();app.use(express.json(),requestInput);
  const auth=(req,res,next)=>{req.user=actor;next();};
  const pedidos={movimiento:async(pid,input,user,isEntrega)=>{
    assert.equal(pid,id);assert.equal(user,actor);
    assert.equal(input.estado,undefined);assert.equal(input.broker_id,undefined);assert.equal(input.pago_completo_confirmado,undefined);
    assert.deepEqual(input,isEntrega?entrega:envio);return {id};
  }};
  app.use('/api/broker-panel',createBrokerPanelRouter(auth,{}, {},pedidos));app.use(errorHandler);
  for(const [op,payload,status] of [['envio',envio,201],['entrega',entrega,200]])
    await request(app).post(`/api/broker-panel/pedidos/${id}/${op}`).send({...payload,estado:'ENTREGADO',broker_id:id,pago_completo_confirmado:true}).expect(status);
});
