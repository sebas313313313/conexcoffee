import test from 'node:test';
import assert from 'node:assert/strict';
import { departamentosFincas, filtrarFincasDepartamento, puntosFincas } from '../src/lib/fincasMapa.js';
import { encuadreMapaIgac, posicionPuntoIgac } from '../src/lib/mapaIgac.js';

const fincas = [
  { id: 'cauca-1', nombre: 'La Bruma', departamento: 'Cauca', latitud: '2.421133', longitud: '-76.604443' },
  { id: 'cauca-2', nombre: 'El Roble', departamento: ' CAUCA ', latitud: 2.6, longitud: -76.5 },
  { id: 'huila-1', nombre: 'La Esperanza', departamento: 'Huila', latitud: 1.85, longitud: -76.05 },
  { id: 'huila-sin-gps', departamento: 'Huila', latitud: null, longitud: '' },
  { id: 'sin-depto', departamento: '', latitud: 4, longitud: -74 },
];

test('filtra departamentos sin confundir espacios, mayúsculas o tildes y cuenta registros sin GPS', () => {
  assert.equal(filtrarFincasDepartamento(fincas, '').length, 5);
  assert.deepEqual(filtrarFincasDepartamento(fincas, 'cauca').map(f => f.id), ['cauca-1','cauca-2']);
  assert.equal(filtrarFincasDepartamento([{ departamento: 'Quindío' }], 'QUINDIO').length, 1);
  assert.equal(filtrarFincasDepartamento(fincas, '__sin_departamento__').length, 1);
  assert.equal(filtrarFincasDepartamento(fincas, 'nariño').length, 0);
  const options = departamentosFincas(fincas);
  assert.equal(options.length, 3);
  assert.equal(options.find(d => d.id === 'huila').cantidad, 2);
  const huila = filtrarFincasDepartamento(fincas, 'huila');
  assert.equal(puntosFincas(huila).length, 1);
});

test('omite coordenadas vacías o inválidas sin crear puntos inventados', () => {
  assert.equal(puntosFincas(fincas).length, 4);
  assert.deepEqual(puntosFincas([{ id: 'x', latitud: 91, longitud: -76 }]), []);
  assert.deepEqual(puntosFincas([{ id: 'x', latitud: '', longitud: null }]), []);
  assert.equal(puntosFincas([{ id: 'cero', latitud: 0, longitud: 0 }]).length, 1);
});

test('encuadra todos los puntos de Colombia en móvil y escritorio con margen para seleccionarlos', () => {
  const points = [...puntosFincas(fincas), { lat: 12.5, lng: -81.7 }, { lat: -4.1, lng: -69.9 }];
  for (const [width,height] of [[320,320],[768,384],[1200,384]]) {
    const frame = encuadreMapaIgac(points, width, height);
    for (const p of points) {
      const position = posicionPuntoIgac(p, frame, frame.zoom, width, height);
      assert.ok(position, `${p.lat},${p.lng} debe quedar visible en ${width}px`);
      assert.ok(position.left >= 20 && position.left <= width-20);
      assert.ok(position.top >= 20 && position.top <= height-20);
    }
  }
});

test('un punto individual queda centrado y un filtro vacío tiene un encuadre finito', () => {
  const point = { lat: 2.421133, lng: -76.604443 };
  const frame = encuadreMapaIgac([point], 320, 320);
  const position = posicionPuntoIgac(point, frame, frame.zoom, 320, 320);
  assert.ok(Math.abs(position.left-160)<0.000001);
  assert.ok(Math.abs(position.top-160)<0.000001);
  const empty = encuadreMapaIgac([], 0, 0);
  assert.ok(Number.isFinite(empty.lat) && Number.isFinite(empty.lng));
  assert.equal(posicionPuntoIgac({ lat: null, lng: -76 }, frame, 12, 320, 320), null);
});
