import test from 'node:test';
import assert from 'node:assert/strict';
import {validateGroupedDetail} from '../modules/hojas_catacion_cva/groupedDetail.js';
import {createGroups,groupedDetail} from '../../frontend/src/features/catador/lib/groupedCupping.js';
const completed=()=>groupedDetail(createGroups().map(group=>({...group,confirmadas:[0,1,2,3,4,5,6,7,8]})));
test('solo se acepta una muestra de cinco tazas con sus nueve fases completas',()=>{
 assert.doesNotThrow(()=>validateGroupedDetail(completed()));
 for(const detail of [null,{tazas:[]},{...completed(),version:2}])assert.throws(()=>validateGroupedDetail(detail),error=>error.statusCode===422);
});
test('rechaza cinco preofertas mezcladas en una hoja, fases sin confirmar y tazas fuera de rango',()=>{
 const mixed=completed();mixed.grupos=Array(5).fill(mixed.grupos[0]);
 const incomplete=completed();incomplete.grupos[0].confirmadas=[0];
 const wrong=completed();wrong.grupos[0].uniformidad.tazasNoUniformes=[6];
 for(const detail of [mixed,incomplete,wrong])assert.throws(()=>validateGroupedDetail(detail),error=>error.statusCode===422);
});
