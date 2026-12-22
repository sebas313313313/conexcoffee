import test from 'node:test';
import assert from 'node:assert/strict';
import { areasFincaPayload } from '../src/features/caficultor/lib/areasFinca.js';

test('registra el área total sin exigir o deducir un área de café sembrado', () => {
  assert.deepEqual(areasFincaPayload({ areaTotal: '10', areaOtrosCultivos: '', areaConservacion: '', unidadArea: 'Hectáreas (ha)' }), {
    area_total_hectareas: 10, area_otros_cultivos_hectareas: 0, area_protegida_hectareas: 0,
  });
});

test('convierte metros cuadrados a hectáreas sin sumar otros usos al área total', () => {
  assert.deepEqual(areasFincaPayload({ areaTotal: '50000', areaOtrosCultivos: '10000', areaConservacion: '5000', unidadArea: 'Metros cuadrados (m²)' }), {
    area_total_hectareas: 5, area_otros_cultivos_hectareas: 1, area_protegida_hectareas: 0.5,
  });
});

test('rechaza áreas ausentes, negativas, no numéricas o con usos mayores al total', () => {
  const base = { areaTotal: 10, areaOtrosCultivos: 2, areaConservacion: 1 };
  for (const value of ['', ' ', null, 0, -1, 'abc', Infinity]) assert.throws(() => areasFincaPayload({ ...base, areaTotal: value }), /área total/);
  assert.throws(() => areasFincaPayload({ ...base, areaOtrosCultivos: -1 }), /negativas/);
  assert.throws(() => areasFincaPayload({ ...base, areaTotal: 2 }), /superar/);
});
