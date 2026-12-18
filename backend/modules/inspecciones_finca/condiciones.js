import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import { pickInput } from '../../middleware/requestInput.js';
import { inspectionFields } from '../../middleware/requestContracts.js';

export const conditionKeys=['estibas_madera_presentes','lugar_limpio_ventilado','empaque_bolsa_hermetica'];
export const tiposFotoInspeccion = ['finca', 'productor', 'almacenamiento', 'cultivo', 'beneficiadero', 'secado', 'oferta', 'muestras'];

export function validateInspectionPhotos(photos) {
 const tipos = new Set(Array.isArray(photos) ? photos.filter((foto) => typeof foto?.url === 'string' && foto.url.trim()).map((foto) => foto.tipo) : []);
 if (tiposFotoInspeccion.some((tipo) => !tipos.has(tipo))) {
  throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
   'Adjunta las fotos de finca, productor, almacenamiento, cultivo, beneficiadero, secado, oferta y muestras.', 'fotos_evidencia', 422);
 }
}

export function validateInspectionConditions(data){
 const invalid=message=>{throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,422);};
 if(conditionKeys.some(key=>typeof data[key]!=='boolean'))invalid('Registra si cada condición de almacenamiento cumple o no cumple');
 const failed=conditionKeys.some(key=>data[key]===false);
 const result=data.resultado_inspeccion || (failed?'SUBSANABLE':'CONFORME');
 if(!['CONFORME','SUBSANABLE','NO_CONFORME'].includes(result))invalid('Selecciona un dictamen válido para la inspección');
 if(failed && result==='CONFORME')invalid('La inspección no puede ser conforme si una condición no cumple');
 const notes=String(data.observaciones_tecnicas || '').trim();
 if((failed || result!=='CONFORME') && !notes)invalid('Describe los incumplimientos y las acciones recomendadas en las observaciones');
 const payload = pickInput(data, inspectionFields);
 const humedadAmbiente = payload.humedad_relativa_ambiente;
 if (humedadAmbiente != null) {
  const value = typeof humedadAmbiente === 'number' || (typeof humedadAmbiente === 'string' && humedadAmbiente.trim()) ? Number(humedadAmbiente) : NaN;
  if (!(value >= 0 && value <= 100)) invalid('La humedad ambiente debe estar entre 0 % y 100 %.');
  payload.humedad_relativa_ambiente = value;
 }
 return {...payload,resultado_inspeccion:result,observaciones_tecnicas:notes || null,
  tipo_empaque_hermetico:data.empaque_bolsa_hermetica?data.tipo_empaque_hermetico || null:null};
}
