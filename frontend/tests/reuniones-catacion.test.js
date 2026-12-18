import test from 'node:test';
import assert from 'node:assert/strict';
import {expandirMuestrasCatacion} from '../src/context/muestras/reuniones.js';
import {selectCatadorData,catadorData} from '../src/context/catador/data.js';
test('una reunión de n preofertas produce una hoja independiente por muestra sin compartir puntajes',()=>{
 const reunion={id:'reunion',codigo_sesion:'RC-1',titulo:'Reunión del laboratorio',catadores:[{id:'catador'}],
  muestras:[{id:'m1',numero_muestra:1,evaluacion_fisica_id:'ef1',mi_puntuacion:88,estado:'Completada'},
    {id:'m2',numero_muestra:2,evaluacion_fisica_id:'ef2',mi_puntuacion:null,estado:'En Proceso'}]};
 const rows=expandirMuestrasCatacion([reunion]);
 assert.deepEqual(rows.map(row=>row.id),['m1','m2']);assert.equal(rows[0].sesion_id,'reunion');
 assert.equal(rows[0].mi_puntuacion,88);assert.equal(rows[1].mi_puntuacion,null);assert.equal(rows[1].codigo_sesion,'RC-1-M2');
 const empty=Object.fromEntries(Object.keys(catadorData.endpoints).map(key=>[key,[]]));
 const state=selectCatadorData({...empty,rawSesionesCatacion:[reunion]});
 assert.equal(state.evaluaciones[0].estado,'Completada');assert.equal(state.evaluaciones[1].estado,'En Proceso');
 assert.equal(state.evaluaciones[1].puntajeFinal,null);
});
