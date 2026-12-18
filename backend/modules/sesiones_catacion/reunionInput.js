import Joi from 'joi';
import {DomainError} from '../../utils/DomainError.js';
import {ERROR_CATALOG} from '../../utils/errorCatalog.js';
export const errorReunion=(message,status=422)=>new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,status);
export const validarIdReunion=id=>{if(Joi.string().uuid().required().validate(id).error)throw errorReunion('Identificador de reunión o muestra inválido');return id;};
export function reunionInput(input={}) {
 const {titulo,objetivo,fecha_sesion,muestras,catador_ids}=input;
 const {value,error}=Joi.object({titulo:Joi.string().trim().min(3).max(200).required(),
  objetivo:Joi.string().trim().max(2000).allow('').default('Evaluación sensorial de muestras de café'),
  fecha_sesion:Joi.string().isoDate().required(),
  muestras:Joi.array().min(1).max(100).unique().items(Joi.string().uuid()).required(),
  catador_ids:Joi.array().min(1).max(20).unique().items(Joi.string().uuid()).required(),
 }).validate({titulo,objetivo,fecha_sesion,muestras,catador_ids},{abortEarly:false});
 if(error)throw errorReunion(`Revisa la reunión: ${error.details.map(item=>item.path.join('.')).join(', ')}`);
 return value;
}
