import test from 'node:test';
import assert from 'node:assert/strict';
import { caficultorData } from '../src/context/caficultor/data.js';
import { createRoleDataController } from '../src/context/shared/roleDataController.js';
import { readRoleCollection } from '../src/context/shared/readRoleCollection.js';

const company = { id: 'empresa-vinculada', nombre: 'Empresa de prueba' };
const sources = path => caficultorData.routes[path] ?? caficultorData.allSources;

test('la empresa vinculada no desaparece al navegar entre fincas, dashboard, lotes y ofertas', async () => {
  const controller = createRoleDataController(caficultorData, async source => source.url === '/fincas/empresa-vinculada' ? [company] : []);
  for (const path of ['/caficultor/fincas', '/caficultor/dashboard', '/caficultor/lotes', '/caficultor/pre-ofertas', '/caficultor/ofertas', '/caficultor/fincas/', '/caficultor/fincas']) {
    await controller.load(path, sources(path));
    assert.equal(controller.getSnapshot().error, null);
    assert.deepEqual(controller.getSnapshot().data.empresaVinculada, company, path);
  }
});

test('una consulta fallida no se interpreta como un productor sin empresa', async () => {
  let fail = false;
  const client = { get: async url => {
    if (url === '/fincas/empresa-vinculada') {
      if (fail) throw new Error('No se pudo consultar la empresa vinculada');
      return { data: [company] };
    }
    return { data: [] };
  } };
  const controller = createRoleDataController(caficultorData, (source,signal) => readRoleCollection(client, source, signal));
  await controller.load('fincas', sources('/caficultor/fincas'));
  fail = true;
  await controller.load('lotes', sources('/caficultor/lotes'));
  assert.match(controller.getSnapshot().error, /empresa vinculada/);
  assert.deepEqual(controller.getSnapshot().data.empresaVinculada, company);
});

test('un perfil realmente sin empresa conserva el estado explícito sin inventar una vinculación', async () => {
  const controller = createRoleDataController(caficultorData, async () => []);
  await controller.load('fincas', sources('/caficultor/fincas'));
  assert.equal(controller.getSnapshot().error, null);
  assert.equal(controller.getSnapshot().data.empresaVinculada, null);
});
