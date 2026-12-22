import test from 'node:test';
import assert from 'node:assert/strict';
import { IGAC_SERVICE, nivelMapaIgac, teselasMapaIgac } from '../src/lib/mapaIgac.js';

test('el servicio oficial del IGAC usa teselas públicas sin claves ni OpenStreetMap', () => {
  const tiles = teselasMapaIgac(2.421133, -76.604443, 12, 800, 320);
  assert.ok(tiles.length > 0 && tiles.length <= 15);
  assert.ok(tiles.some(t => t.id === '12/2020/1176'));
  assert.ok(tiles.every(t => t.src.startsWith(`${IGAC_SERVICE}/tile/`) && !t.src.includes('?')));
  assert.equal(new Set(tiles.map(t => t.id)).size, tiles.length);
});

test('la ubicación de la finca cae en el centro de las teselas, también en móvil', () => {
  for (const [width,height] of [[320,208],[768,320],[1100,288]]) {
    const tiles = teselasMapaIgac(0, 0, 12, width, height);
    const center = tiles.find(tile => tile.id === '12/2048/2048');
    assert.ok(center);
    assert.equal(center.left, width / 2);
    assert.equal(center.top, height / 2);
    const minLeft = Math.min(...tiles.map(t => t.left));
    const maxRight = Math.max(...tiles.map(t => t.left + 256));
    assert.ok(minLeft <= 0 && maxRight >= width);
  }
});

test('valida coordenadas, dimensiones y límites de zoom antes de generar solicitudes', () => {
  for (const args of [[null, -76, 12, 800, 320], [91, -76, 12, 800, 320], [2, -76, 12, 0, 300], [2, -76, 12, NaN, 300]]) {
    assert.deepEqual(teselasMapaIgac(...args), []);
  }
  assert.equal(nivelMapaIgac(1), 3);
  assert.equal(nivelMapaIgac(30), 15);
  assert.equal(nivelMapaIgac('abc'), 12);
  assert.ok(teselasMapaIgac(90, 180, 15, 800, 320).every(t => Number(t.id.split('/')[1]) >= 0));
  assert.ok(teselasMapaIgac(2, -76, 12, 10000, 10000).length <= 60);
});
