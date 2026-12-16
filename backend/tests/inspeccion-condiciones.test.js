import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInspectionConditions } from '../modules/inspecciones_finca/condiciones.js';

const base={estibas_madera_presentes:true,lugar_limpio_ventilado:true,empaque_bolsa_hermetica:true,tipo_empaque_hermetico:'GrainPro'};
test('guarda incumplimientos reales como subsanables, sin convertir el no en sí',()=>{
 const result=validateInspectionConditions({...base,estibas_madera_presentes:false,observaciones_tecnicas:' Instalar estibas y separar los sacos del piso. '});
 assert.equal(result.estibas_madera_presentes,false);assert.equal(result.resultado_inspeccion,'SUBSANABLE');
 assert.equal(result.observaciones_tecnicas,'Instalar estibas y separar los sacos del piso.');
 assert.equal(validateInspectionConditions({...base,empaque_bolsa_hermetica:false,observaciones_tecnicas:'Cambiar el empaque'}).tipo_empaque_hermetico,null);
});
test('solo permite conforme si todas las condiciones están cumplidas; exige evaluar y justificar hallazgos',()=>{
 assert.equal(validateInspectionConditions(base).resultado_inspeccion,'CONFORME');
 for(const extra of [{estibas_madera_presentes:null},{estibas_madera_presentes:'false'},{lugar_limpio_ventilado:false},
  {estibas_madera_presentes:false,resultado_inspeccion:'CONFORME',observaciones_tecnicas:'Hallazgo'},{resultado_inspeccion:'NO_CONFORME'}]){
  assert.throws(()=>validateInspectionConditions({...base,...extra}),error=>error.statusCode===422);
 }
 assert.equal(validateInspectionConditions({...base,resultado_inspeccion:'NO_CONFORME',observaciones_tecnicas:'Contaminación observada'}).resultado_inspeccion,'NO_CONFORME');
});
