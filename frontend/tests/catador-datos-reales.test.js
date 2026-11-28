import test from 'node:test';
import assert from 'node:assert/strict';
import { catadorData, selectCatadorData } from '../src/context/catador/data.js';
import { selectCatadorSummary } from '../src/context/catador/summary.js';
import { mapSesionSensorial } from '../src/context/mappers.js';

test('catación solo muestra sesiones de la API y no conserva demos anteriores', () => {
  const raw = Object.fromEntries(Object.keys(catadorData.endpoints).map(key => [key, []]));
  assert.deepEqual(catadorData.createInitialState().evaluaciones, []);
  assert.deepEqual(selectCatadorData(raw, { evaluaciones: [{ id: 'demo', esDePrueba: true }] }).evaluaciones, []);
  const result = selectCatadorData({ ...raw, rawSesionesCatacion: [{ id: 'sesion-real', titulo: 'Catación asignada', mi_puntuacion: null }] });
  assert.deepEqual(result.evaluaciones.map(ev => ev.id), ['sesion-real']);
  assert.equal(selectCatadorSummary(result).avgSca, null);
});

test('los datos ausentes no se completan con nombres, fechas ni puntajes inventados', () => {
  const mapped = mapSesionSensorial({ id: 's' }, { preofertas: [{ id: 'ajena', finca_id: 'f' }],
    fincas: [{ id: 'f', nombre_finca: 'Finca ajena' }], catadores: [{ id: 'otro', nombres: 'Otro' }] });
  assert.equal(mapped.finca, 'Sin registrar');
  assert.equal(mapped.catador, 'Sin registrar');
  assert.equal(mapped.fecha, 'Sin registrar');
  assert.equal(mapped.fragancia, null);
  assert.equal(mapped.puntajeFinal, null);
  const summary = selectCatadorSummary({ evaluaciones: [mapped, { id: 'completa', estado: 'Completada', puntajeFinal: 0 }] });
  assert.equal(summary.avgSca, '0.00');
  assert.equal(summary.stats[2].value, '0');
});
