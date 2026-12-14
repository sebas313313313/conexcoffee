import test from 'node:test';
import assert from 'node:assert/strict';
import {entregaHabilitada,envioPedidoLabel,movimientoPedidoPayload} from '../src/features/broker/lib/pedidos.js';

test('entregar requiere envío, pago confirmado por backend y pedido activo',()=>{
  const pedido={estado:'ANTICIPO_PAGADO_RESERVADO',envio_local:{estado:'ENVIADO'},pago_completo_confirmado:false};
  assert.equal(entregaHabilitada(pedido),false);
  assert.equal(entregaHabilitada({...pedido,estado:'PAGADO_TOTAL_AUTORIZADO'}),false);
  assert.equal(entregaHabilitada({...pedido,pago_completo_confirmado:true}),true);
  for(const estado of ['CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO'])assert.equal(entregaHabilitada({...pedido,estado,pago_completo_confirmado:true}),false);
  assert.equal(entregaHabilitada({...pedido,envio_local:null,pago_completo_confirmado:true}),false);
  assert.equal(entregaHabilitada({...pedido,envio_local:{estado:'ENTREGADO'},pago_completo_confirmado:true}),false);
});
test('seguimiento distingue envío y entrega; el payload no envía permisos ni estados',()=>{
  assert.equal(envioPedidoLabel({}),'Sin envío registrado');
  assert.equal(envioPedidoLabel({envio_local:{estado:'ENVIADO'}}),'Enviado al comprador');
  assert.equal(envioPedidoLabel({envio_local:{estado:'ENTREGADO'}}),'Entregado al comprador');
  const dto=movimientoPedidoPayload({fecha_entrega:'2026-12-01T10:00:00-05:00',recibido_por:'Comprador',estado:'ENTREGADO',pago_completo_confirmado:true},true);
  assert.equal(dto.fecha_entrega,'2026-12-01T15:00:00.000Z');
  assert.equal(dto.estado,undefined);assert.equal(dto.pago_completo_confirmado,undefined);
});
