import Joi from 'joi';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
export const invalidMuestra = (message,status=422) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,status);
const text = max => Joi.string().trim().max(max);
const notes = text(2000).allow('',null);
const instant = Joi.string().isoDate();
const uuid = Joi.string().uuid().lowercase();
function validate(schema,input) {
  const {error,value}=schema.validate(input,{abortEarly:false,convert:true});
  if(error)throw invalidMuestra(`Revisa los datos de la muestra: ${error.details.map(item=>item.path.join('.')).join(', ')}`);
  return value;
}
export function validateMuestraDate(value,label,minimum=null,now=Date.now()) {
  const time=Date.parse(value);
  if(!Number.isFinite(time) || time>now+60000 || (minimum && time<Date.parse(minimum))) {
    throw invalidMuestra(`Revisa ${label}: no puede estar en el futuro ni ser anterior al movimiento previo`);
  }
  return value;
}
export function receptionInput(input={}) {
  const {codigo_qr}=input;
  return validate(Joi.object({codigo_qr:text(2048).min(1).required()}),{codigo_qr});
}
export function originDispatchInput(input={}) {
  const {broker_id,empresa_courier,numero_guia_rastreo,fecha_despacho}=input;
  const data=validate(Joi.object({broker_id:uuid.required(),empresa_courier:text(100).min(1).required(),
    numero_guia_rastreo:text(100).min(1).required(),fecha_despacho:instant.required()}),
    {broker_id,empresa_courier,numero_guia_rastreo,fecha_despacho});
  validateMuestraDate(data.fecha_despacho,'la fecha del despacho de origen');
  return data;
}
export function dispatchInput(input={}) {
  const {destinatario,items,empresa_courier,numero_guia_rastreo,fecha_envio,observaciones}=input;
  const data=validate(Joi.object({destinatario:Joi.object({comprador_id:uuid.allow(null),nombre:text(150).min(2).required(),
    empresa:text(150).allow('',null),correo:text(150).email({tlds:{allow:false}}).allow('',null),telefono:text(30).allow('',null),
    pais:text(80).min(2).required(),ciudad:text(100).min(1).required(),direccion:text(400).min(3).required()}).required(),
    items:Joi.array().min(1).max(20).unique('banco_id').items(Joi.object({banco_id:uuid.required(),
      cantidad_paquetes:Joi.number().strict().integer().min(1).max(10000).required(),peso_paquete_gramos:Joi.number().strict().integer().min(130).max(150).required()})).required(),
    empresa_courier:text(100).min(1).required(),numero_guia_rastreo:text(100).min(1).required(),fecha_envio:instant.required(),observaciones:notes}),
    {destinatario,items,empresa_courier,numero_guia_rastreo,fecha_envio,observaciones});
  if(!data.destinatario.correo && !data.destinatario.telefono)throw invalidMuestra('Registra al menos un correo o teléfono del destinatario');
  validateMuestraDate(data.fecha_envio,'la fecha de envío');
  return data;
}
export function deliveryInput(input={}) {
  const {fecha_entrega,recibido_por,observaciones}=input;
  return validate(Joi.object({fecha_entrega:instant.required(),recibido_por:text(150).min(2).required(),observaciones:notes}),
    {fecha_entrega,recibido_por,observaciones});
}
