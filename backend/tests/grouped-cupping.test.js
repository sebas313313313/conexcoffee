import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGroupedDetail } from '../modules/hojas_catacion_cva/groupedDetail.js';
import { createGroups, groupedDetail } from '../../frontend/src/features/catador/lib/groupedCupping.js';

const completed = () => groupedDetail(createGroups().map((g) => ({ ...g, confirmadas: [0, 1, 2, 3, 4, 5, 6, 7, 8] })));
test('el guardado acepta el detalle completo de cinco grupos y conserva los formatos históricos', () => {
  assert.doesNotThrow(() => validateGroupedDetail(completed()));
  assert.doesNotThrow(() => validateGroupedDetail({ tazas: [] }));
});
test('rechaza 25 evaluaciones individuales, grupos incompletos y tazas fuera de su grupo', () => {
  const tooMany = completed();
  tooMany.grupos = Array.from({ length: 25 }, () => tooMany.grupos[0]);
  const incomplete = completed();
  incomplete.grupos[2].confirmadas = [0];
  const wrongCup = completed();
  wrongCup.grupos[0].uniformidad.tazasNoUniformes = [6];
  for (const detail of [tooMany, incomplete, wrongCup]) {
    assert.throws(() => validateGroupedDetail(detail), (e) => e.statusCode === 422);
  }
});
