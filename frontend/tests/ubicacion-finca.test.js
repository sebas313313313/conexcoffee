import test from 'node:test';
import assert from 'node:assert/strict';
import { coordenadasFinca, coordenadasPayload, enlacesGoogleMaps } from '../src/lib/ubicacionFinca.js';
import { selectTecnicoData } from '../src/context/tecnico/data.js';

test('valida coordenadas decimales sin convertir ubicaciones vacías en cero', () => {
  assert.deepEqual(coordenadasFinca('2.444814', '-76.614739'), { lat: 2.444814, lng: -76.614739 });
  assert.deepEqual(coordenadasFinca(0, 0), { lat: 0, lng: 0 });
  assert.deepEqual(coordenadasFinca(-90, 180), { lat: -90, lng: 180 });
  for (const pair of [[null, null], ['', ''], [' ', 0], [false, -76], [91, -76], [2, -181], ['2,4', '-76'], [NaN, 1]]) {
    assert.equal(coordenadasFinca(...pair), null);
    assert.equal(enlacesGoogleMaps(...pair), null);
  }
  assert.deepEqual(coordenadasPayload('', null), { latitud: null, longitud: null });
  assert.throws(() => coordenadasPayload(2.4, ''), /latitud y longitud/);
});

test('Google Maps recibe el destino exacto y puede tomar el origen del dispositivo', () => {
  const links = enlacesGoogleMaps('2.444814', '-76.614739');
  const ruta = new URL(links.ruta), mapa = new URL(links.mapa);
  assert.equal(ruta.origin, 'https://www.google.com');
  assert.equal(ruta.pathname, '/maps/dir/');
  assert.equal(ruta.searchParams.get('api'), '1');
  assert.equal(ruta.searchParams.get('destination'), '2.444814,-76.614739');
  assert.equal(ruta.searchParams.get('dir_action'), 'navigate');
  assert.equal(ruta.searchParams.has('origin'), false);
  assert.equal(mapa.searchParams.get('query'), '2.444814,-76.614739');
});

test('la visita del AT usa únicamente la ubicación de la finca asignada', () => {
  const sources = { rawInspecciones: [], rawPreofertas: [{ id: 'pre', finca_id: 'finca', asistente_tecnico_id: 'at', estado: 'EN_INSPECCION_CAMPO' }],
    rawCaficultores: [], rawLotes: [], rawTecnicos: [], rawFincas: [{ id: 'otra', latitud: 10, longitud: 20 }, { id: 'finca', latitud: '2.4', longitud: '-76.6' }] };
  const [visita] = selectTecnicoData(sources).visitas;
  assert.equal(visita.finca_id, 'finca');
  assert.equal(visita.latitud, '2.4');
  assert.equal(visita.longitud, '-76.6');
  const [sinUbicacion] = selectTecnicoData({ ...sources, rawFincas: [sources.rawFincas[0]] }).visitas;
  assert.equal(sinUbicacion.latitud, null);
  assert.equal(sinUbicacion.longitud, null);
});
