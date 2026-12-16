// Etiquetas de presentación. Los códigos del pedido se conservan para filtros y operaciones.
export const ESTADOS_PEDIDO = Object.freeze({
  PENDIENTE_ANTICIPO_30: 'Pendiente de pagar el anticipo (30 %)',
  ANTICIPO_PAGADO_RESERVADO: 'Café reservado · Falta pagar el saldo',
  PENDIENTE_SALDO_70: 'Pendiente de pagar el saldo (70 %)',
  PAGADO_TOTAL_AUTORIZADO: 'Pago completo · Entrega autorizada',
  LOTE_SUSTITUIDO: 'Lote de café sustituido',
  REEMBOLSADO: 'Dinero reembolsado',
  CANCELADO: 'Pedido cancelado',
});

export function pedidoEstadoLabel(estado) {
  return Object.hasOwn(ESTADOS_PEDIDO, estado) ? ESTADOS_PEDIDO[estado] : 'Estado sin identificar';
}
