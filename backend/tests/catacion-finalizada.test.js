import test from 'node:test';
import assert from 'node:assert/strict';
import { sequelize } from '../config/database.js';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';
import Sesion from '../modules/sesiones_catacion/SesionCatacion.js';
import Fisica from '../modules/evaluaciones_fisicas/EvaluacionFisica.js';
import Preoferta from '../modules/preofertas/Preoferta.js';
import Asignacion from '../modules/sesiones_catacion/AsignacionSesionCatacion.js';
import Hoja from '../modules/hojas_catacion_cva/HojaCatacionCva.js';
import HojaService from '../modules/hojas_catacion_cva/services/HojaCatacionCvaService.js';
import HojaRepo from '../modules/hojas_catacion_cva/repository/HojaCatacionCvaRepository.js';
import SesionService from '../modules/sesiones_catacion/services/SesionCatacionService.js';

const conflict = e => e.statusCode === 409 && /finalizada/.test(e.message);
const transaction = { LOCK: { UPDATE: 'UPDATE' } };

test('el primer envío finaliza la hoja y devuelve su resultado para la vista de consulta', async t => {
  t.mock.method(sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(sequelize, 'query', async () => [[{ id: 'catador' }]]);
  let locked = false;
  let sessionScore;
  const session = { evaluacion_fisica_id: 'fisica', toJSON: () => ({ id: 'sesion' }),
    update: async data => { sessionScore = data.puntuacion_sca_global; } };
  t.mock.method(Sesion, 'findByPk', async (_id, opts) => { if (opts.lock) locked = true; return session; });
  t.mock.method(Fisica, 'findByPk', async () => ({ preoferta_id: 'pre' }));
  t.mock.method(Preoferta, 'findByPk', async () => ({ estado: 'PENDIENTE_EVALUACION_LAB' }));
  const assignment = { estado: 'PENDIENTE', update: async data => Object.assign(assignment, data) };
  t.mock.method(Asignacion, 'findOne', async () => assignment);
  const sheet = { id: 'hoja', puntuacion_catador_individual: null, update: async data => Object.assign(sheet, data) };
  t.mock.method(Hoja, 'findOrCreate', async () => { assert.equal(locked, true); return [sheet]; });
  t.mock.method(Hoja, 'findByPk', async () => sheet);
  t.mock.method(Hoja, 'findAll', async () => [sheet]);
  const input = { puntuacion_catador: 85, conclusion_catador: 'Resultado original', detalle_evaluacion: { version: 1 } };
  const result = await new Workflow().registrarCatacion('sesion', input, { userRole: 'CATADOR', userId: 'usuario' });
  assert.equal(result.estado, 'Completada');
  assert.equal(result.mi_puntuacion, 85);
  assert.equal(result.mi_hoja_id, 'hoja');
  assert.equal(sessionScore, 85);
  assert.equal(assignment.estado, 'COMPLETADA');
  assert.deepEqual(result.detalle_evaluacion, input.detalle_evaluacion);
  await assert.rejects(new Workflow().registrarCatacion('sesion', { ...input, puntuacion_catador: 99 },
    { userRole: 'CATADOR', userId: 'usuario' }), conflict);
  assert.equal(sheet.puntuacion_catador_individual, 85);
  assert.equal(sessionScore, 85);
});

test('un guardado que no deja hoja persistida no marca la asignación como completada', async t => {
  t.mock.method(sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(sequelize, 'query', async () => [[{ id: 'catador' }]]);
  t.mock.method(Sesion, 'findByPk', async () => ({ evaluacion_fisica_id: 'fisica', update: () => assert.fail('No modificar promedio') }));
  t.mock.method(Fisica, 'findByPk', async () => ({ preoferta_id: 'pre' }));
  t.mock.method(Preoferta, 'findByPk', async () => ({ estado: 'PENDIENTE_EVALUACION_LAB' }));
  t.mock.method(Asignacion, 'findOne', async () => ({ estado: 'PENDIENTE', update: () => assert.fail('No completar sin hoja') }));
  t.mock.method(Hoja, 'findOrCreate', async () => [{ id: 'no-persistida', update: async () => {} }]);
  t.mock.method(Hoja, 'findByPk', async () => null);
  await assert.rejects(new Workflow().registrarCatacion('sesion', { puntuacion_catador: 85 },
    { userRole: 'CATADOR', userId: 'usuario' }), e => e.statusCode === 422 && /confirmar el guardado/.test(e.message));
});

test('un reenvío conserva nota, detalle, firma y fecha originales incluso con puntaje cero', async t => {
  t.mock.method(sequelize, 'transaction', async fn => fn(transaction));
  t.mock.method(sequelize, 'query', async () => [[{ id: 'catador' }]]);
  t.mock.method(Sesion, 'findByPk', async (_id, opts) => {
    assert.equal(opts.transaction, transaction);
    return { evaluacion_fisica_id: 'fisica', update: () => assert.fail('No recalcular el promedio') };
  });
  t.mock.method(Fisica, 'findByPk', async () => ({ preoferta_id: 'pre' }));
  t.mock.method(Preoferta, 'findByPk', async () => ({ estado: 'PENDIENTE_EVALUACION_LAB' }));
  t.mock.method(Asignacion, 'findOne', async () => ({ estado: 'COMPLETADA', update: () => assert.fail('No modificar asignación') }));
  const original = { puntuacion_catador_individual: 0, detalle_evaluacion: { original: true },
    fecha_catacion: '2026-11-27', firma_digital_catador: 'firma' };
  t.mock.method(Hoja, 'findOrCreate', async () => [{ ...original, update: () => assert.fail('No modificar hoja') }]);
  await assert.rejects(new Workflow().registrarCatacion('sesion', { puntuacion_catador: 99 },
    { userRole: 'CATADOR', userId: 'usuario' }), conflict);
  assert.equal(original.puntuacion_catador_individual, 0);
});

test('las rutas genéricas y la ingesta JSON tampoco sobrescriben ni eliminan una hoja finalizada', async t => {
  const frozen = { id: 'hoja', sesion_id: 'sesion', catador_id: 'catador', puntuacion_catador_individual: 86 };
  t.mock.method(sequelize, 'transaction', async fn => fn(transaction));
  const lockSession = async (_id, opts) => {
    assert.equal(opts.lock, transaction.LOCK.UPDATE);
    return { id: 'sesion' };
  };
  t.mock.method(Sesion, 'findByPk', lockSession);
  t.mock.method(Sesion, 'findOne', opts => lockSession(null, opts));
  t.mock.method(Hoja, 'findOne', async () => frozen);
  t.mock.method(Hoja, 'findAll', async () => [frozen]);
  const repo = { findById: async () => frozen };
  const service = new HojaService(repo);
  await assert.rejects(service.create({ sesion_id: 'sesion', catador_id: 'catador' }), conflict);
  await assert.rejects(service.update('hoja', { puntuacion_catador_individual: 99 }), conflict);
  await assert.rejects(service.delete('hoja'), conflict);
  await assert.rejects(new HojaRepo().guardarDesdeJson({ payload: { evaluacion: { codigo: 'CVA-1' } }, catadorId: 'catador' }), conflict);
  const sessions = new SesionService({ findById: async () => ({ id: 'sesion' }) });
  await assert.rejects(sessions.update('sesion', { puntuacion_sca_global: 99 }), conflict);
  await assert.rejects(sessions.delete('sesion'), conflict);
});

test('QR y recarga conservan el resultado propio y el detalle para consulta', async t => {
  const row = { id: 'sesion', toJSON: () => ({ id: 'sesion' }) };
  const saved = { id: 'hoja', sesion_id: 'sesion', puntuacion_catador_individual: 88,
    detalle_evaluacion: { grupos: [{ numero: 1 }] }, conclusion_catador: 'Conclusión original', fecha_catacion: '2026-11-27' };
  const { default: Catador } = await import('../modules/catadores/Catador.js');
  t.mock.method(Catador, 'findOne', async () => ({ id: 'catador', activo: true }));
  t.mock.method(Hoja, 'findOne', async () => saved);
  t.mock.method(Hoja, 'findAll', async () => [saved]);
  t.mock.method(Asignacion, 'findAll', async () => [{ sesion_id: 'sesion' }]);
  t.mock.method(Asignacion, 'findOrCreate', async () => [{ estado: 'COMPLETADA' }, false]);
  const service = new SesionService({ findByCodigoWithQrDetails: async () => row,
    findAll: async () => ({ rows: [row], meta: {} }) });
  const qr = await service.assignFromQr('CVA-1', 'usuario');
  const listing = await service.getAllForUser({}, { id: 'usuario', rol_principal: 'CATADOR' });
  for (const result of [qr.sesion, listing.data[0]]) {
    assert.equal(result.estado, 'Completada');
    assert.equal(result.mi_puntuacion, 88);
    assert.deepEqual(result.detalle_evaluacion, saved.detalle_evaluacion);
    assert.equal(result.conclusion_catador, saved.conclusion_catador);
  }
});
