import test from 'node:test';
import assert from 'node:assert/strict';
import { tecnicoData, selectTecnicoData } from '../src/context/tecnico/data.js';
import { createRoleDataController } from '../src/context/shared/roleDataController.js';
import { readRoleCollection } from '../src/context/shared/readRoleCollection.js';
import { toQueryResult } from '../src/hooks/contextAdapter.js';

const finca = { id: 'finca', nombre_finca: 'La Bruma', municipio: 'Popayán', latitud: '2.421133', longitud: '-76.604443' };
const productor = { id: 'productor', nombres: 'Ana', apellidos: 'Pérez' };
const pre = { id: 'pre', finca_id: finca.id, caficultor_id: productor.id, asistente_tecnico_id: 'at', estado: 'EN_INSPECCION_CAMPO', finca_asignada: finca, productor_asignado: productor };
const empty = { rawInspecciones: [], rawPreofertas: [], rawFincas: [], rawCaficultores: [], rawLotes: [], rawTecnicos: [] };

test('el AT conserva nombre, productor y GPS al cargar solo sus preofertas asignadas', async () => {
  const controller = createRoleDataController(tecnicoData, async source => source.url === '/preofertas' ? [pre] : []);
  await controller.load('precintos', tecnicoData.routes['/tecnico/precintos']);
  const [visita] = controller.getSnapshot().data.visitas;
  assert.equal(visita.finca, finca.nombre_finca);
  assert.equal(visita.caficultor, 'Ana Pérez');
  assert.equal(visita.latitud, finca.latitud);
  assert.equal(visita.longitud, finca.longitud);
  assert.equal(visita.finca_cargada, true);
});

test('la ficha faltante no se confunde con una finca existente sin coordenadas', () => {
  const [faltante] = selectTecnicoData({ ...empty, rawPreofertas: [{ ...pre, finca_asignada: null }] }).visitas;
  assert.equal(faltante.finca_cargada, false);
  const [sinGps] = selectTecnicoData({ ...empty, rawPreofertas: [{ ...pre, finca_asignada: { ...finca, latitud: null, longitud: null } }] }).visitas;
  assert.equal(sinGps.finca_cargada, true);
  assert.equal(sinGps.finca, finca.nombre_finca);
  assert.equal(sinGps.latitud, null);
});

test('si se usa el directorio, la carga del AT recorre todas las páginas de fincas', async () => {
  const client = { get: async (url, { params }) => {
    if (url === '/fincas') return { data: params.page === 1 ? [{ id: 'otra' }] : [finca], meta: { totalPages: 2 } };
    if (url === '/preofertas') return { data: [{ ...pre, finca_asignada: null, productor_asignado: null }] };
    return { data: [] };
  } };
  const controller = createRoleDataController(tecnicoData, (source,signal) => readRoleCollection(client, source, signal));
  await controller.load('dashboard', tecnicoData.allSources);
  assert.equal(controller.getSnapshot().data.visitas[0].finca, finca.nombre_finca);
  assert.equal(controller.getSnapshot().data.visitas[0].longitud, finca.longitud);
});

test('un error de lectura se propaga a la pantalla con opción de reintentar', async () => {
  const error = new Error('No se pudo consultar la finca');
  const query = toQueryResult([], false, error.message, () => {});
  assert.equal(query.isError, true);
  assert.equal(query.error.message, error.message);
  assert.equal(toQueryResult([], false, null).isError, false);
  const client = { get: async url => { if (url === '/fincas') throw error; return { data: [] }; } };
  const controller = createRoleDataController(tecnicoData, (source,signal) => readRoleCollection(client, source, signal));
  await controller.load('dashboard', tecnicoData.allSources);
  assert.equal(controller.getSnapshot().error, error.message);
});
