import test from 'node:test';
import assert from 'node:assert/strict';
import { brokerData, selectBrokerData } from '../src/context/broker/data.js';
import { selectCarteraBroker } from '../src/context/broker/summary.js';
import { createRoleDataController } from '../src/context/shared/roleDataController.js';
import { readRoleCollection } from '../src/context/shared/readRoleCollection.js';
import { number, usd, date } from '../src/features/broker/lib/format.js';

test('no carga datos del almacenamiento local y un catálogo vacío permanece vacío', () => {
  const original=globalThis.localStorage;
  globalThis.localStorage={getItem(){throw Error('No debe leer demos');}};
  try {
    const initial=brokerData.createInitialState();
    assert.ok(Object.values(initial).every(rows=>Array.isArray(rows)&&rows.length===0));
    const fresh=selectBrokerData({}, {...initial,contenedores:[{id:'antiguo'}]});
    assert.ok(Object.values(fresh).every(rows=>rows.length===0));
  } finally { if(original===undefined)delete globalThis.localStorage;else globalThis.localStorage=original; }
});
test('conserva precios, puntajes y ausencias sin inventar valores comerciales', () => {
  const input={rawOfertas:[{id:'oferta',precio_kg_usd:0,resultado_catacion:null}],rawPedidos:[
    {id:'pagado',estado:'PAGADO_TOTAL_AUTORIZADO'},{id:'pendiente',estado:'PENDIENTE_ANTICIPO_30'},
    {id:'cancelado',estado:'CANCELADO'},
  ]};
  const result=selectBrokerData(input);
  assert.equal(result.ofertasLibres,input.rawOfertas);
  assert.equal(result.ofertasLibres[0].resultado_catacion,null);
  assert.deepEqual(result.ventas.map(p=>p.id),['pagado','pendiente']);
  assert.deepEqual(result.pedidosPagados.map(p=>p.id),['pagado']);
  assert.equal(number(null),'Sin registrar');assert.equal(number(0),'0');assert.equal(usd(undefined),'Sin registrar');
  assert.match(date('2026-12-13'),/^13\b/);
});
test('las consultas son estrictas y un error se muestra en vez de introducir datos demo', async () => {
  assert.ok(Object.values(brokerData.endpoints).every(source=>source.strictResponse && source.url.startsWith('/broker-panel/')));
  const controller=createRoleDataController(brokerData,async()=>{throw Error('Sin conexión');});
  await controller.load('broker',brokerData.allSources);
  assert.equal(controller.getSnapshot().error,'Sin conexión');
  assert.equal(controller.getSnapshot().data.contenedores.length,0);
  await assert.rejects(readRoleCollection({get:async()=>{throw Error('Servidor');}},brokerData.endpoints.rawPedidos,new AbortController().signal),/Servidor/);
});
test('la cartera utiliza únicamente compradores y pagos vinculados recibidos del servidor', () => {
  const cartera=selectCarteraBroker({compradoresRegistrados:[{id:'c',pais_destino:'Otro destino'}],
    pedidosPagados:[{id:'p',comprador_id:'c',estado:'PAGADO_TOTAL_AUTORIZADO',monto_total_usd:200,fecha_pedido:'2026-12-01'}]},'País del broker');
  assert.equal(cartera.clientes.length,1);assert.equal(cartera.clientes[0].totalUsd,200);
});
