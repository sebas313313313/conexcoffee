import test from 'node:test';
import assert from 'node:assert/strict';
import { receiptPayload,dispatchPayload,deliveryPayload } from '../src/features/broker/lib/muestras.js';
import { selectBrokerData } from '../src/context/broker/data.js';
test('la recepción envía únicamente el código QR, sin permitir elegir café ni peso',()=>{
  assert.deepEqual(receiptPayload({codigo_qr:'qr-real',preoferta_id:'ajena',peso_recibido_gramos:999999}),{codigo_qr:'qr-real'});
});
test('los formularios envían fechas y cantidades reales sin generar guías ni clientes de ejemplo',()=>{

  const dispatch=dispatchPayload({destinatario:{comprador_id:'',nombre:'Contacto'},items:[{banco_id:'real',cantidad_paquetes:'2',peso_paquete_gramos:'150'}],
    fecha_envio:'2026-12-13T11:00:00-05:00',numero_guia_rastreo:'guia-local',empresa_courier:'Mensajería'});
  assert.equal(dispatch.destinatario.comprador_id,null);assert.equal(dispatch.numero_guia_rastreo,'guia-local');
  assert.deepEqual(dispatch.items,[{banco_id:'real',cantidad_paquetes:2,peso_paquete_gramos:150}]);
  assert.equal(deliveryPayload({fecha_entrega:'2026-12-13T12:00:00-05:00',recibido_por:'Persona'}).recibido_por,'Persona');
});
test('el contexto conserva bancos y envíos del servidor y sus saldos cero',()=>{
  const bank=[{id:'banco',saldo_gramos:0}],shipments=[{id:'envio',estado:'ENTREGADO'}];
  const state=selectBrokerData({rawMuestras:bank,rawEnviosMuestras:shipments});
  assert.equal(state.muestras,bank);assert.equal(state.enviosMuestras,shipments);
});
