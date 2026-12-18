import test from 'node:test';
import assert from 'node:assert/strict';
import { resultadosPublicos } from '../modules/trazabilidad_escaneos/resultadosPublicos.js';

const answers=value=>Object.fromEntries(['afectivaFragancia','afectivaAroma','afectivoSabor','afectivoSaborResidual','afectivoAcidez','afectivoDulzor',
  'afectivoBoca','afectivoGlobal','intensidadFragancia','intensidadAroma','intensidadSabor','intensidadSaborResidual','intensidadAcidez','intensidadDulzor','intensidadBoca'].map(key=>[key,value]));
const sheet=(score,value=5,count=1)=>({puntaje_sca:score,catador_id:'ID-PRIVADO',nombre:'Nombre privado',detalle_evaluacion:{version:3,notaFinal:'Nota privada',
  grupos:Array.from({length:count},(_,index)=>({numero:index+1,respuestas:answers(value)}))}});

test('sin laboratorio ni catadores se conserva la ficha y no se inventa puntaje o perfil',()=>{
  const result=resultadosPublicos(null,[]);
  assert.equal(result.analisis_fisico,null);assert.equal(result.catacion.estado,'PENDIENTE');
  assert.equal(result.catacion.puntaje_sca,null);assert.equal(result.catacion.perfil_sensorial,null);
});
test('análisis físico disponible se muestra aunque el panel esté incompleto, sin publicar un promedio parcial',()=>{
  const physical={humedad_porcentaje:10.5,es_conforme:false,defectos_primer_grupo:0};
  const result=resultadosPublicos(physical,[sheet(85),sheet(null)]);
  assert.equal(result.analisis_fisico,physical);assert.equal(result.catacion.estado,'EN_PROCESO');
  assert.equal(result.catacion.catadores_total,2);assert.equal(result.catacion.catadores_completados,1);
  assert.equal(result.catacion.puntaje_sca,null);assert.equal(result.catacion.perfil_sensorial,null);
});
test('panel completo publica SCA y perfil con el mismo peso por catador, sin hojas ni datos privados',()=>{
  const result=resultadosPublicos(null,[sheet(80,5),sheet('90',9,1)]);
  assert.equal(result.catacion.estado,'COMPLETA');assert.equal(result.catacion.puntaje_sca,85);
  assert.equal(result.catacion.perfil_sensorial.valoracion[0].value,7);
  assert.equal(result.catacion.perfil_sensorial.intensidad[0].value,7);
  assert.doesNotMatch(JSON.stringify(result),/ID-PRIVADO|Nombre privado|Nota privada|detalle_evaluacion/);
});
test('hojas antiguas sin detalle mantienen su SCA y no inventan los ejes del radar',()=>{
  const result=resultadosPublicos(null,[{puntaje_sca:0,detalle_evaluacion:null}]);
  assert.equal(result.catacion.puntaje_sca,0);
  assert.ok(result.catacion.perfil_sensorial.valoracion.every(axis=>axis.value===null));
  assert.ok(result.catacion.perfil_sensorial.intensidad.every(axis=>axis.value===null));
});
test('excluye puntuaciones inválidas, respeta escalas y deduplica descriptores guardados',()=>{
  for(const value of [null,'',true,101,-1,'no-numérico'])assert.equal(resultadosPublicos(null,[sheet(value)]).catacion.puntaje_sca,null);
  const hoja=sheet(85,15);
  hoja.detalle_evaluacion.grupos[0].respuestas.descriptoresFragancia=['Jazmín',' Cacao '];
  hoja.detalle_evaluacion.grupos[0].respuestas.descriptoresSabor=['cacao','Miel'];
  const result=resultadosPublicos(null,[hoja]);
  assert.equal(result.catacion.perfil_sensorial.valoracion[0].value,null);
  assert.equal(result.catacion.perfil_sensorial.intensidad[0].value,15);
  assert.deepEqual(result.catacion.perfil_sensorial.descriptores,['Jazmín','Cacao','Miel']);
});
