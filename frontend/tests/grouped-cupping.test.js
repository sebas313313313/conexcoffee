import test from 'node:test';
import assert from 'node:assert/strict';
import { createGroups, groupComplete, updateGroup, confirmGroupPhase, groupScore, groupedDetail } from '../src/features/catador/lib/groupedCupping.js';

test('son cinco formularios grupales y cada grupo representa cinco tazas', () => {
  const groups = createGroups();
  assert.equal(groups.length, 5);
  assert.deepEqual(groups.map((g) => g.cantidad_tazas), [5, 5, 5, 5, 5]);
  assert.equal(groups.some(groupComplete), false);
  groups[0].respuestas.gustos.push('dulce');
  assert.deepEqual(groups[1].respuestas.gustos, []);
});

test('completa todas las fases de un grupo antes de comenzar el siguiente: 45 pasos, no 225', () => {
  let state = { grupos: createGroups(), indiceGrupo: 0, fase: 0 };
  for (let group = 0; group < 5; group++) {
    for (let phase = 0; phase < 9; phase++) {
      assert.equal(state.indiceGrupo, group);
      assert.equal(state.fase, phase);
      state = confirmGroupPhase(state.grupos, state.indiceGrupo, state.fase);
    }
    assert.equal(groupComplete(state.grupos[group]), true);
    if (group < 4) assert.equal(state.fase, 0);
  }
  assert.equal(state.fase, 9);
  assert.equal(state.grupos.every(groupComplete), true);
});

test('modificar un grupo conserva los otros y exige confirmar de nuevo solo su fase', () => {
  let groups = createGroups().map((g) => ({ ...g, confirmadas: [0, 1, 2, 3, 4, 5, 6, 7, 8] }));
  groups = updateGroup(groups, 1, 2, 'respuestas', 'intensidadSabor', 12);
  assert.equal(groups[1].respuestas.intensidadSabor, 12);
  assert.equal(groups[0].respuestas.intensidadSabor, 8);
  assert.equal(groupComplete(groups[1]), false);
  assert.equal(groupComplete(groups[0]), true);
  assert.equal(confirmGroupPhase(groups, 1, 2).fase, 9);
});

test('uniformidad y defectos identifican tazas dentro de un grupo sin crear formularios individuales', () => {
  let groups = createGroups();
  const before = groupScore(groups[0]);
  groups = updateGroup(groups, 0, 8, 'uniformidad', 'tazasDefectuosas', [2]);
  groups = updateGroup(groups, 0, 8, 'uniformidad', 'tipoDefecto', 'fenolico');
  assert.ok(Math.abs(groupScore(groups[0]) - (before - 4)) < 0.01);
  assert.deepEqual(groups[1].uniformidad.tazasDefectuosas, []);
  const detail = groupedDetail(groups, 'Conclusión de los grupos');
  assert.equal(detail.version, 2);
  assert.equal(detail.grupos.length, 5);
  assert.equal(detail.tazas_por_grupo, 5);
  assert.equal(Object.hasOwn(detail, 'tazas'), false);
  assert.deepEqual(JSON.parse(JSON.stringify(detail)).grupos[0].uniformidad.tazasDefectuosas, [2]);
});
