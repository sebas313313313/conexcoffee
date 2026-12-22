import test from 'node:test';
import assert from 'node:assert/strict';
import { MuestrasPrecintoService } from '../modules/inventario_precintos_qr/services/MuestrasPrecintoService.js';
import { assertPrecintoDisponible, precintoWhere } from '../modules/inventario_precintos_qr/precintoInput.js';
import { requestFields } from '../middleware/requestContracts.js';

const id = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const transaction = { LOCK: { UPDATE: 'UPDATE' } };
const context = { id, tecnico_id: 'tecnico', empresa_id: 'empresa', estado: 'EN_INSPECCION_CAMPO' };
const input = { preoferta_id: id, token_qr_muestra_lab: id, token_qr_muestra_comercial: other };
const makePrecinto = (token, extra = {}) => ({ id: token, token_qr_externo: token, codigo_suncho_precinto: `PX-${token}`,
  tipo_precinto: 'MUESTRA', estado: 'VINCULADO_A_MUESTRA', muestra_preoferta_id: id, muestra_destino: token === id ? 'LABORATORIO' : 'COMERCIAL', ...extra });
function serviceFor(precintos, existing = false) {
  const db = { query: async (sql, options) => {
    assert.equal(options.transaction, transaction);
    assert.equal(options.replacements.id, id);
    if (sql.includes('FROM cosechas.preofertas p')) {
      assert.match(sql, /FOR UPDATE OF p/);
      assert.match(sql, /COALESCE\(p.empresa_aliada_asignada_id,c.empresa_exportadora_id\)/);
      return [[context]];
    }
    return [existing ? [{ id }] : []];
  } };
  const service = new MuestrasPrecintoService(db, { findAll: async options => {
    assert.equal(options.where.empresa_id, 'empresa');
    assert.equal(options.where.asistente_tecnico_id, 'tecnico');
    assert.equal(options.lock, 'UPDATE');
    return precintos;
  } });
  return service;
}
test('acepta QR externo, URL de trazabilidad y serial; rechaza entradas arbitrarias', () => {
  assert.deepEqual(precintoWhere(`https://tunnel.example.test/trazabilidad/${id}/?x=1`), { token_qr_externo: id });
  assert.deepEqual(precintoWhere(`PX-${id}`), { codigo_suncho_precinto: `PX-${id}` });
  for (const code of ['', '<script>', `https://host/otro/${id}`, { token: id }]) {
    assert.throws(() => precintoWhere(code), e => e.statusCode === 422);
  }
});
test('no intercambia tipos ni permite usar un precinto consumido o ajeno', () => {
  assert.throws(() => assertPrecintoDisponible(makePrecinto(id, { estado: 'EN_CUSTODIA_TECNICO' }), 'SACO'), /para muestras/);
  assert.throws(() => assertPrecintoDisponible(makePrecinto(id, { tipo_precinto: 'SACO', estado: 'EN_CUSTODIA_TECNICO' }), 'MUESTRA'), /para sacos/);
  assert.throws(() => assertPrecintoDisponible(null, 'MUESTRA'), /custodia/);
  assert.throws(() => assertPrecintoDisponible(makePrecinto(id, { estado: 'VINCULADO_A_MUESTRA' }), 'MUESTRA'), /custodia/);
});
test('exige dos muestras distintas y bloquea reemplazos en una inspección registrada', async () => {
  const precintos = [makePrecinto(id), makePrecinto(other)];
  const service = serviceFor(precintos);
  const prepared = await service.preparar({ id, rol_principal: 'ASISTENTE_TECNICO' }, input, transaction);
  assert.equal(prepared.laboratorio.id, id);
  assert.equal(prepared.comercial.id, other);
  await assert.rejects(service.preparar({}, { ...input, token_qr_muestra_comercial: id }, transaction), /destino indicado/);
  await assert.rejects(service.preparar({}, { preoferta_id: id, token_qr_muestra_lab: id }, transaction), /QR externo/);
  await assert.rejects(serviceFor(precintos, true).preparar({}, input, transaction), /no se pueden reemplazar/);
  await assert.rejects(serviceFor([precintos[0]]).preparar({}, input, transaction), /destino indicado/);
});
test('vincula ambos destinos en la misma transacción de la inspección', async () => {
  const updates = [];
  const precintos = [id, other].map(token => makePrecinto(token, { update: async (data, options) => {
    assert.equal(options.transaction, transaction); updates.push(data);
  } }));
  const service = serviceFor(precintos);
  const prepared = await service.preparar({}, input, transaction);
  await service.vincular(prepared, { id: 'inspeccion' }, transaction);
  assert.deepEqual(updates.map(p => p.muestra_destino), ['LABORATORIO','COMERCIAL']);
  assert.ok(updates.every(p => p.estado === 'VINCULADO_A_MUESTRA' && p.muestra_preoferta_id === id && p.inspeccion_muestra_id === 'inspeccion'));
});
test('el contrato HTTP acepta únicamente los nuevos campos previstos', () => {
  assert.ok(requestFields('POST','/api/inventario-precintos-qr/preparar-preoferta').includes('pesos_sacos_kg'));
  assert.ok(requestFields('POST','/api/inspecciones-campo').includes('token_qr_muestra_lab'));
  assert.ok(!requestFields('POST','/api/inventario-precintos-qr/validar-muestra').includes('estado'));
  assert.ok(!requestFields('PUT','/api/inspecciones-campo/id').includes('token_qr_muestra_lab'));
});
