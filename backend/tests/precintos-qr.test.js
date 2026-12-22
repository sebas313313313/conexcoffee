import test from 'node:test';
import assert from 'node:assert/strict';
import { InventarioPrecintoQrService } from '../modules/inventario_precintos_qr/services/InventarioPrecintoQrService.js';
import { sequelize } from '../config/database.js';
import SacoCafe from '../modules/sacos_cafe/SacoCafe.js';
import muestras from '../modules/inventario_precintos_qr/services/MuestrasPrecintoService.js';

test('crea dos muestras y los sacos ya vinculados; repetir corrige pesos sin duplicar QR', async t => {
  const preoferta = '11111111-1111-4111-8111-111111111111';
  const seals = [], sacks = [];
  t.mock.method(sequelize, 'transaction', async fn => fn({ LOCK: { UPDATE: 'UPDATE' } }));
  t.mock.method(sequelize, 'query', async () => [sacks.map(s => ({ id: s.id }))]);
  t.mock.method(muestras, 'contexto', async () => ({ id: preoferta, tecnico_id: 'tecnico', empresa_id: 'empresa' }));
  t.mock.method(SacoCafe, 'findAll', async () => sacks);
  t.mock.method(SacoCafe, 'max', async () => sacks.length);
  t.mock.method(SacoCafe, 'create', async input => {
    const sack = { ...input, id: String(sacks.length), update: async data => Object.assign(sack, data) };
    sacks.push(sack); return sack;
  });
  const service = new InventarioPrecintoQrService({ model: {
    findAll: async () => seals.filter(q => q.tipo_precinto === 'MUESTRA'),
    create: async input => { const q = { ...input, id: String(seals.length) }; seals.push(q); return q; },
  } });
  const input = { preoferta_id: preoferta, pesos_sacos_kg: [70, 65.5] };
  assert.equal((await service.prepararPreoferta({}, input)).cantidad, 4);
  assert.deepEqual(seals.slice(0,2).map(q => q.muestra_destino), ['LABORATORIO','COMERCIAL']);
  assert.ok(seals.every(q => q.empresa_id === 'empresa' && q.asistente_tecnico_id === 'tecnico'));
  assert.ok(seals.slice(0,2).every(q => q.muestra_preoferta_id === preoferta && q.estado === 'VINCULADO_A_MUESTRA'));
  assert.deepEqual(sacks.map(s => s.peso_neto_kg), [70, 65.5]);
  assert.equal(new Set(seals.map(q => q.token_qr_externo)).size, 4);
  await service.prepararPreoferta({}, { ...input, pesos_sacos_kg: [72, 64] });
  assert.equal(seals.length, 4);
  assert.deepEqual(sacks.map(s => s.peso_neto_kg), [72, 64]);
  sacks[0].estado_saco = 'EMBARCADO';
  await assert.rejects(service.prepararPreoferta({}, input), /salieron de finca/);
});

test('rechaza generar QR para una preoferta ajena', async t => {
  t.mock.method(sequelize, 'transaction', async fn => fn({}));
  t.mock.method(muestras, 'contexto', async () => { throw new Error('Preoferta ajena'); });
  await assert.rejects(new InventarioPrecintoQrService({}).prepararPreoferta({}, { preoferta_id: 'ajena', pesos_sacos_kg: [70] }), /ajena/);
});
