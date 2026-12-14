const inactivos = new Set(['CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO']);
export const pedidoInactivo = pedido => inactivos.has(pedido.estado);
export const entregaHabilitada = pedido => !pedidoInactivo(pedido)
  && pedido.envio_local?.estado==='ENVIADO' && pedido.pago_completo_confirmado===true;
export const envioPedidoLabel = pedido => pedido.envio_local?.estado==='ENTREGADO' ? 'Entregado al comprador'
  : pedido.envio_local?.estado==='ENVIADO' ? 'Enviado al comprador' : 'Sin envío registrado';
export function movimientoPedidoPayload(values, entrega) {
  if(entrega) {
    const {fecha_entrega,recibido_por,observaciones_entrega}=values;
    return {fecha_entrega:new Date(fecha_entrega).toISOString(),recibido_por,observaciones_entrega};
  }
  const {empresa_courier,numero_guia_rastreo,destinatario,direccion_entrega,ciudad,pais,fecha_envio,observaciones_envio}=values;
  return {empresa_courier,numero_guia_rastreo,destinatario,direccion_entrega,ciudad,pais,
    fecha_envio:new Date(fecha_envio).toISOString(),observaciones_envio};
}
