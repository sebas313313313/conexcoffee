import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSensory, sensoryAxes } from '../src/context/empresa/sensorial.js';

const responses = value => Object.fromEntries([...sensoryAxes.valoracion,...sensoryAxes.intensidad].map(([,key])=>[key,value]));
const sheet = (id,value,count=5) => ({ catador_id:id,puntaje_sca:77.78,detalle_evaluacion:{version:2,
  grupos:Array.from({length:count},(_,i)=>({numero:i+1,puntuacion:70+i,respuestas:responses(value)}))} });

test('cada catador pesa igual en el perfil aunque falten grupos en una hoja',()=>{
  const result=summarizeSensory([sheet('a',5),sheet('b',9,1)]);
  assert.equal(result.profile[0].value,7);
  assert.equal(result.max,9);assert.equal(result.canDraw,true);
  assert.equal(result.groups[0].value,70);assert.equal(result.groups[0].count,2);
  assert.equal(result.groups[4].value,74);assert.equal(result.groups[4].count,1);
});
test('la intensidad mantiene la escala de 1 a 15 del formulario',()=>{
  const result=summarizeSensory([sheet('a',1),sheet('b',15)],'intensidad');
  assert.equal(result.max,15);assert.equal(result.profile[0].value,8);
  assert.equal(result.canDraw,true);
  assert.equal(summarizeSensory([sheet('a',0)],'intensidad').canDraw,false);
  assert.equal(summarizeSensory([sheet('a',0)]).canDraw,false,'Cero no es una valoración válida de 1 a 9');
});
test('no inventa atributos para hojas históricas ni incorpora pendientes o medidas inválidas',()=>{
  const pending={...sheet('pendiente',9),puntaje_sca:null};
  const historical={catador_id:'vieja',puntaje_sca:88,detalle_evaluacion:null};
  const result=summarizeSensory([pending,historical]);
  assert.equal(result.completedCount,1);assert.equal(result.detailedCount,0);
  assert.equal(result.canDraw,false);assert.equal(result.hasGroups,false);
  assert.ok(result.profile.every(axis=>axis.value===null));
  assert.ok(result.groups.every(group=>group.value===null));
});
test('usa los puntajes guardados por grupo sin recalcular el resultado SCA de la hoja',()=>{
  const source=sheet('a',7);source.puntaje_sca=0;source.detalle_evaluacion.grupos[0].puntuacion=0;
  const result=summarizeSensory([source]);
  assert.equal(result.completedCount,1);assert.equal(result.groups[0].value,0);
  assert.equal(source.puntaje_sca,0);
  assert.equal(summarizeSensory([sheet('b',99)]).canDraw,false);
});
test('los descriptores vienen de las respuestas guardadas y se deduplican',()=>{
  const source=sheet('a',7);
  source.detalle_evaluacion.grupos[0].respuestas.descriptoresFragancia=['Jazmín','Cacao'];
  source.detalle_evaluacion.grupos[1].respuestas.descriptoresSabor=[' cacao ','Miel'];
  assert.deepEqual(summarizeSensory([source]).descriptors.map(label=>label.toLocaleLowerCase('es')),['jazmín','cacao','miel']);
});
