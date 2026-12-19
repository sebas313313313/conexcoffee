import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { createClienteAxios } from '../src/config/createClienteAxios.js';
import { getErrorMessage } from '../src/lib/httpErrors.js';
import { readRoleCollection } from '../src/context/shared/readRoleCollection.js';

const success = (config, data, status = 200) => ({ config, data, status, statusText: 'OK', headers: {} });
const failure = (config, status, data = { error: { message: 'Sin acceso a esta muestra' } }) =>
  new axios.AxiosError('Solicitud rechazada', 'ERR_BAD_RESPONSE', config, null,
    status ? success(config, data, status) : undefined);

test('conserva baseURL, cookies, cabeceras, timeout, parámetros y señales de las consultas', async () => {
  const client = createClienteAxios('/api');
  const signal = new AbortController().signal;
  let called = false;
  client.defaults.adapter = async config => {
    called = true;
    assert.equal(config.baseURL, '/api');
    assert.equal(config.withCredentials, true);
    assert.equal(config.timeout, 15000);
    assert.equal(config.headers.get('Content-Type'), 'application/json');
    assert.equal(config.headers.get('X-Requested-With'), 'XMLHttpRequest');
    assert.equal(config.signal, signal);
    assert.equal(config.strictResponse, true);
    assert.equal(config.skipAuthRedirect, true);
    assert.equal(config.url, '/preofertas');
    assert.deepEqual(config.params, { page: 2, limit: 100, activo: false, buscar: 'café de origen' });
    assert.match(client.getUri(config), /^\/api\/preofertas\?page=2&limit=100&activo=false&buscar=/);
    return success(config, { status: 'success', data: [] });
  };
  await client.get('/preofertas', {
    params: { page: 2, limit: 100, activo: false, buscar: 'café de origen' },
    signal, strictResponse: true, skipAuthRedirect: true,
  });
  assert.equal(called, true);
});

test('las escrituras conservan método y payload con false, cero, null y listas', async () => {
  const client = createClienteAxios('https://backend.example.test/api');
  const body = { activo: false, cantidad: 0, observacion: null, muestras: ['muestra-a', 'muestra-b'] };
  for (const method of ['post', 'put', 'patch', 'delete']) {
    client.defaults.adapter = async config => {
      assert.equal(config.method, method);
      assert.equal(config.url, '/recurso/identificador');
      assert.deepEqual(JSON.parse(config.data), body);
      return success(config, { status: 'success', data: { id: 'guardado' } }, 201);
    };
    const response = await client.request({ method, url: '/recurso/identificador', data: body, strictResponse: true });
    assert.deepEqual(response.data, { id: 'guardado' });
    assert.equal(response.status, 201);
  }
});

test('desempaqueta el sobre del backend conservando metadatos, cabeceras y respuesta original', async () => {
  const client = createClienteAxios('/api');
  for (const data of [[{ id: 'registro' }], { id: 'registro' }, [], null, 0, false]) {
    const envelope = { status: 'success', data, meta: { totalPages: 3 }, error: null };
    client.defaults.adapter = async config => ({ ...success(config, envelope), headers: { 'x-trace-id': 'trace' } });
    const response = await client.get('/coleccion');
    assert.deepEqual(response.data, data);
    assert.deepEqual(response.meta, envelope.meta);
    assert.deepEqual(response.rawEnvelope, envelope);
    assert.equal(response.headers.get('x-trace-id'), 'trace');
  }
});

test('respuestas sin sobre y descargas conservan su contenido y opciones', async () => {
  const client = createClienteAxios('/api');
  const blob = new Blob(['informe'], { type: 'application/pdf' });
  client.defaults.adapter = async config => {
    assert.equal(config.responseType, 'blob');
    assert.equal(config.timeout, 45000);
    return success(config, blob);
  };
  const response = await client.get('/preofertas/id/documentos-empresa/ficha', { responseType: 'blob', timeout: 45000 });
  assert.equal(response.data, blob);
  for (const data of [[1, 2], { resultado: 'directo' }, 'sin sobre']) {
    client.defaults.adapter = async config => success(config, data);
    assert.deepEqual((await client.get('/publica')).data, data);
  }
});

test('strictResponse propaga errores HTTP y de red sin fabricar una respuesta exitosa', async () => {
  const client = createClienteAxios('/api');
  for (const status of [400, 401, 403, 404, 409, 422, 429, 500, 503, undefined]) {
    let calls = 0;
    client.defaults.adapter = async config => { calls++; throw failure(config, status); };
    await assert.rejects(client.post('/sesiones-catacion/id/muestras/muestra/resultado', { puntuacion_catador: 80 }, { strictResponse: true }),
      error => error.response?.status === status);
    assert.equal(calls, 1, 'No reintenta escrituras ni duplica envíos');
  }
});

test('se conserva el respaldo de las consultas opcionales y el rechazo del conflicto 409', async t => {
  t.mock.method(console, 'warn', () => {});
  const client = createClienteAxios('/api');
  for (const status of [400, 401, 403, 404, 422, 429, 500, undefined]) {
    client.defaults.adapter = async config => { throw failure(config, status); };
    const response = await client.post('/recurso', { id: 'previo', activo: false, cantidad: 0, observacion: null });
    assert.deepEqual(response.data, { id: 'previo', activo: false, cantidad: 0, observacion: null });
    assert.equal(response._isFallback, true);
    assert.equal(response.statusText, 'Fallback Local State');
  }
  client.defaults.adapter = async config => { throw failure(config, 409); };
  await assert.rejects(client.post('/recurso', {}), error => error.response.status === 409);
});

test('401 mantiene el comportamiento de sesión, skipAuthRedirect y strictResponse', async t => {
  t.mock.method(console, 'warn', () => {});
  let cleared = 0;
  const client = createClienteAxios('/api', () => { cleared++; });
  client.defaults.adapter = async config => { throw failure(config, 401); };
  await assert.rejects(client.get('/usuarios-sistema/perfil'));
  assert.equal(cleared, 1);
  await assert.rejects(client.get('/usuarios-sistema/perfil', { skipAuthRedirect: true }));
  await assert.rejects(client.get('/usuarios-sistema/perfil', { strictResponse: true }));
  await assert.rejects(client.get('/sesiones-catacion', { strictResponse: true }));
  const optional = await client.get('/coleccion-opcional');
  assert.equal(optional._isFallback, true);
  assert.equal(cleared, 1);
});

test('cancelar no activa respaldos, ni expulsa la sesión, ni ejecuta solicitudes nuevas', async () => {
  let called = 0, cleared = 0;
  const client = createClienteAxios('/api', () => { cleared++; });
  client.defaults.adapter = async () => { called++; throw new axios.CanceledError(); };
  await assert.rejects(client.get('/sesiones-catacion'), axios.isCancel);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(client.get('/preofertas', { signal: controller.signal }), axios.isCancel);
  assert.equal(called, 1);
  assert.equal(cleared, 0);
});

test('el lector paginado sigue recibiendo los registros de todas las páginas y la misma señal', async () => {
  const client = createClienteAxios('/api');
  const signal = new AbortController().signal;
  const pages = [];
  client.defaults.adapter = async config => {
    assert.equal(config.signal, signal);
    pages.push(config.params.page);
    return success(config, { status: 'success', data: [{ id: config.params.page }], meta: { totalPages: 3 } });
  };
  const records = await readRoleCollection(client, { url: '/preofertas', allPages: true, strictResponse: true }, signal);
  assert.deepEqual(pages, [1, 2, 3]);
  assert.deepEqual(records, [{ id: 1 }, { id: 2 }, { id: 3 }]);
});

test('la UI mantiene los mensajes del backend, de red y de timeout', () => {
  assert.equal(getErrorMessage(failure({}, 422)), 'Sin acceso a esta muestra');
  assert.equal(getErrorMessage({ response: { data: { message: 'Mensaje' } } }), 'Mensaje');
  assert.equal(getErrorMessage({ response: { data: { msg: 'Mensaje corto' } } }), 'Mensaje corto');
  assert.equal(getErrorMessage({ response: { data: { error: 'Error simple' } } }), 'Error simple');
  assert.equal(getErrorMessage({ code: 'ECONNABORTED' }), 'La solicitud tardó demasiado. Intenta de nuevo.');
  assert.equal(getErrorMessage(new Error('Sin conexión')), 'Sin conexión');
  assert.equal(getErrorMessage({ response: { data: {} } }, 'Alternativo'), 'Alternativo');
});
