import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import { pickInput } from '../../middleware/requestInput.js';
import { inspectionFields } from '../../middleware/requestContracts.js';

export const conditionKeys=['estibas_madera_presentes','lugar_limpio_ventilado','empaque_bolsa_hermetica'];
export function validateInspectionConditions(data){
 const invalid=message=>{throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,422);};
 if(conditionKeys.some(key=>typeof data[key]!=='boolean'))invalid('Registra si cada condición de almacenamiento cumple o no cumple');
 const failed=conditionKeys.some(key=>data[key]===false);
 const result=data.resultado_inspeccion || (failed?'SUBSANABLE':'CONFORME');
 if(!['CONFORME','SUBSANABLE','NO_CONFORME'].includes(result))invalid('Selecciona un dictamen válido para la inspección');
 if(failed && result==='CONFORME')invalid('La inspección no puede ser conforme si una condición no cumple');
 const notes=String(data.observaciones_tecnicas || '').trim();
 if((failed || result!=='CONFORME') && !notes)invalid('Describe los incumplimientos y las acciones recomendadas en las observaciones');
 return {...pickInput(data,inspectionFields),resultado_inspeccion:result,observaciones_tecnicas:notes || null,
  tipo_empaque_hermetico:data.empaque_bolsa_hermetica?data.tipo_empaque_hermetico || null:null};
}
