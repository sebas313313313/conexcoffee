import Joi from 'joi';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
export const eventoError=(message,status=422)=>new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,status);
const text=max=>Joi.string().trim().min(1).max(max).required();
const optional=max=>Joi.string().trim().max(max).allow('',null);
function validate(schema,input) {
  const {value,error}=schema.validate(input,{abortEarly:false});
  if(error)throw eventoError(`Revisa los datos: ${error.details.map(item=>item.path.join('.')).join(', ')}`);
  return value;
}
export function eventoId(id) {
  if(Joi.string().uuid().required().validate(id).error)throw eventoError('Identificador de evento o asistente inválido');
  return id;
}
export function eventoInput(input={}) {
  const {tipo,titulo,descripcion,lugar,direccion,ciudad,pais,fecha_inicio,fecha_fin,cupo}=input;
  const dto=validate(Joi.object({tipo:Joi.string().valid('EVENTO','MESA_CATACION').required(),titulo:text(150),descripcion:optional(3000),
    lugar:text(150),direccion:text(400),ciudad:text(100),pais:text(80),fecha_inicio:Joi.string().isoDate().required(),
    fecha_fin:Joi.string().isoDate().required(),cupo:Joi.number().strict().integer().min(1).max(10000).allow(null).default(null)}),
    {tipo,titulo,descripcion,lugar,direccion,ciudad,pais,fecha_inicio,fecha_fin,cupo});
  if(Date.parse(dto.fecha_fin)<=Date.parse(dto.fecha_inicio))throw eventoError('La hora de fin debe ser posterior al inicio');
  if(Date.parse(dto.fecha_inicio)<Date.now()-60000)throw eventoError('El evento debe programarse para una fecha actual o futura');
  return dto;
}
export function asistenteInput(input={}) {
  const {nombre,empresa,correo,telefono,observaciones}=input;
  const dto=validate(Joi.object({nombre:text(150),empresa:optional(150),correo:Joi.string().trim().lowercase().max(150)
    .email({tlds:{allow:false}}).allow('',null),telefono:Joi.string().trim().max(30).pattern(/^[+\d\s().-]{6,30}$/).allow('',null),observaciones:optional(2000)}),
    {nombre,empresa,correo,telefono,observaciones});
  if(!dto.correo && !dto.telefono)throw eventoError('Registra al menos un correo o teléfono del asistente');
  if(dto.telefono && dto.telefono.replace(/\D/g,'').length<6)throw eventoError('Revisa el teléfono del asistente');
  return dto;
}
export function estadoAsistenteInput(input={}) {
  const {estado}=input;
  return validate(Joi.object({estado:Joi.string().valid('INSCRITO','ASISTIO','NO_ASISTIO','RETIRADO').required()}),{estado});
}
export function cierreEventoInput(input={}) {
  const {estado}=input;
  return validate(Joi.object({estado:Joi.string().valid('FINALIZADO','CANCELADO').required()}),{estado});
}
