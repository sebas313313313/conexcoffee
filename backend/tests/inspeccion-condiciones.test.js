import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInspectionConditions, validateInspectionPhotos, tiposFotoInspeccion } from '../modules/inspecciones_finca/condiciones.js';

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

test('la inspección conserva la humedad ambiente opcional y valida su escala porcentual', () => {
 assert.equal(validateInspectionConditions({ ...base, humedad_relativa_ambiente: '64.5' }).humedad_relativa_ambiente, 64.5);
 assert.equal(validateInspectionConditions({ ...base, humedad_relativa_ambiente: 0 }).humedad_relativa_ambiente, 0);
 assert.equal(validateInspectionConditions({ ...base, humedad_relativa_ambiente: null }).humedad_relativa_ambiente, null);
 assert.equal(validateInspectionConditions(base).humedad_relativa_ambiente, undefined);
 for (const humedad_relativa_ambiente of [-0.1, 100.1, '', false]) {
  assert.throws(() => validateInspectionConditions({ ...base, humedad_relativa_ambiente }), { statusCode: 422 });
 }
});

test('la inspección técnica exige una foto disponible por cada categoría', () => {
 assert.deepEqual(tiposFotoInspeccion, ['finca', 'productor', 'almacenamiento', 'cultivo', 'beneficiadero', 'secado', 'oferta', 'muestras']);
 const photos = tiposFotoInspeccion.map((tipo) => ({ tipo, nombre: `${tipo}.webp`, url: `/api/imagenes/inspecciones-${tipo}.webp` }));
 assert.doesNotThrow(() => validateInspectionPhotos(photos));
 for (const { tipo } of photos) {
  assert.throws(() => validateInspectionPhotos(photos.filter((photo) => photo.tipo !== tipo)), { statusCode: 422 });
 }
 assert.throws(() => validateInspectionPhotos([...photos.slice(0, -1), { tipo: 'muestras', url: '' }]), { statusCode: 422 });
});
