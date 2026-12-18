import test from 'node:test';
import assert from 'node:assert/strict';
import {createGroups,groupComplete,updateGroup,confirmGroupPhase,groupScore,groupedDetail} from '../src/features/catador/lib/groupedCupping.js';
test('una hoja es una muestra de cinco tazas, con respuestas independientes de otras muestras',()=>{
 const a=createGroups(),b=createGroups();assert.equal(a.length,1);assert.equal(a[0].cantidad_tazas,5);
 a[0].respuestas.gustos.push('dulce');assert.deepEqual(b[0].respuestas.gustos,[]);
});
test('se completan nueve fases de una sola muestra antes de enviar',()=>{
 let state={grupos:createGroups(),indiceGrupo:0,fase:0};
 for(let phase=0;phase<9;phase++){assert.equal(state.fase,phase);state=confirmGroupPhase(state.grupos,0,phase);}
 assert.equal(state.fase,9);assert.equal(groupComplete(state.grupos[0]),true);
 const edited=updateGroup(state.grupos,0,2,'respuestas','intensidadSabor',12);
 assert.equal(groupComplete(edited[0]),false);assert.equal(confirmGroupPhase(edited,0,2).fase,9);
});
test('los defectos se identifican entre las cinco tazas y el payload solo contiene esta muestra',()=>{
 let groups=createGroups();const before=groupScore(groups[0]);
 groups=updateGroup(groups,0,8,'uniformidad','tazasDefectuosas',[2]);groups=updateGroup(groups,0,8,'uniformidad','tipoDefecto','fenolico');
 assert.ok(Math.abs(groupScore(groups[0])-(before-4))<0.01);
 const detail=groupedDetail(groups);assert.equal(detail.version,3);assert.equal(detail.estructura,'MUESTRA_5_TAZAS');
 assert.equal(detail.cantidad_grupos,1);assert.equal(detail.grupos.length,1);assert.equal(detail.tazas_por_grupo,5);
});
