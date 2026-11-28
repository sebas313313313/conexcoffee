import test from 'node:test';
import assert from 'node:assert/strict';
import { selectLaboratorioSummary } from '../src/context/laboratorio/summary.js';

test('el dashboard conserva la identidad y calcula indicadores solo con mediciones reales', () => {
  const state = { analisisFisicos: [
    { id: 'a', codigo: 'EF-1', fecha_analisis: '2026-11-01', finca_origen: 'La Palma', caficultor_origen: 'Ana Pérez', variedad_origen: 'Castillo', humedad_porcentaje: '12', es_conforme: true },
    { id: 'b', codigo: 'EF-2', fecha_analisis: '2026-11-02', finca_origen: null, finca: 'Nombre de ejemplo', humedad_porcentaje: null, es_conforme: false },
    { id: 'c', codigo: 'EF-3', fecha_analisis: '2026-11-03', humedad_porcentaje: '10', es_conforme: null },
  ], preofertasAsignadas: [{}], trillasPendientes: [{}, {}] };
  const { stats, muestrasResumen } = selectLaboratorioSummary(state);
  assert.deepEqual(stats.map(s => s.value), ['3', '3', '11.0%', '1']);
  assert.deepEqual(muestrasResumen.map(m => m.id), ['c', 'b', 'a']);
  assert.equal(muestrasResumen[1].finca, null);
  assert.equal(muestrasResumen[1].humedad, null);
  assert.equal(muestrasResumen[1].estado, 'No conforme');
  assert.equal(muestrasResumen[2].finca, 'La Palma');
  assert.equal(muestrasResumen[2].caficultor, 'Ana Pérez');
  assert.equal(muestrasResumen[2].variedad, 'Castillo');
  assert.equal(muestrasResumen[2].codigo, 'EF-1');
  assert.equal(state.analisisFisicos[0].id, 'a');
});

test('un laboratorio sin análisis no genera filas ni promedios de ejemplo', () => {
  const { stats, muestrasResumen } = selectLaboratorioSummary({ analisisFisicos: [] });
  assert.deepEqual(muestrasResumen, []);
  assert.deepEqual(stats.map(s => s.value), ['0', '0', 'Sin datos', '0']);
});
