export const localDateTime = (value = new Date()) => {
  const date = new Date(value);
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
};
export const instant = value => {
  if (!value || Number.isNaN(Date.parse(value))) throw new Error('Registra una fecha y hora válida.');
  return new Date(value).toISOString();
};
export const receiptPayload = ({ codigo_qr }) => ({ codigo_qr });
export const dispatchPayload = form => ({destinatario:{...form.destinatario,comprador_id:form.destinatario.comprador_id || null},
  items:form.items.map(item=>({banco_id:item.banco_id,cantidad_paquetes:Number(item.cantidad_paquetes),peso_paquete_gramos:Number(item.peso_paquete_gramos)})),
  empresa_courier:form.empresa_courier,numero_guia_rastreo:form.numero_guia_rastreo,fecha_envio:instant(form.fecha_envio),observaciones:form.observaciones});
export const deliveryPayload = form => ({fecha_entrega:instant(form.fecha_entrega),recibido_por:form.recibido_por,observaciones:form.observaciones});
