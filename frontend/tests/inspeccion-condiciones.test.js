import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectionAssessment } from '../src/features/tecnico/lib/condicionesInspeccion.js';

test('distingue una condición no evaluada de un incumplimiento registrado',()=>{
 const pending={estibas_madera_presentes:null,lugar_limpio_ventilado:null,empaque_bolsa_hermetica:null};
 assert.equal(inspectionAssessment(pending).complete,false);
 const result=inspectionAssessment({estibas_madera_presentes:false,lugar_limpio_ventilado:true,empaque_bolsa_hermetica:true});
 assert.equal(result.complete,true);assert.equal(result.requiresNotes,true);assert.equal(result.result,'SUBSANABLE');
 assert.equal(result.failed.length,1);
});
test('no aprueba automáticamente los incumplimientos y respeta el dictamen del AT',()=>{
 const conditions={estibas_madera_presentes:false,lugar_limpio_ventilado:false,empaque_bolsa_hermetica:true,resultado_inspeccion:'CONFORME'};
 assert.equal(inspectionAssessment(conditions).result,'SUBSANABLE');
 assert.equal(inspectionAssessment({...conditions,resultado_inspeccion:'NO_CONFORME'}).result,'NO_CONFORME');
 assert.equal(inspectionAssessment({...conditions,estibas_madera_presentes:true,lugar_limpio_ventilado:true,resultado_inspeccion:''}).result,'CONFORME');
});
