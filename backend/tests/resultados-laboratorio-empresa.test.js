import test from 'node:test';
import assert from 'node:assert/strict';
import { sequelize } from '../config/database.js';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';
import Fisica from '../modules/evaluaciones_fisicas/EvaluacionFisica.js';

test('el informe usa el análisis y sesión vigentes y conserva las mediciones y hojas originales', async t => {
  const transaction = {};
  t.mock.method(sequelize, 'transaction', async fn => fn(transaction));
  const physical = { id: 'ef-vigente', humedad_porcentaje: '11.25', detalle_analisis_fisico: { almendra: 280 } };
  const details = { grupos: [{ numero: 1, cantidad_tazas: 5, puntuacion: 85 }] };
  t.mock.method(Fisica, 'findByPk', async (id, options) => {
    assert.equal(id, physical.id);
    assert.equal(options.transaction, transaction);
    return { toJSON: () => physical };
  });
  const sheets = [{ catador_id: 'c1', nombre: 'Catador Uno', puntaje_sca: 0, detalle_evaluacion: details },
    { catador_id: 'c2', nombre: 'Catador Dos', puntaje_sca: null, detalle_evaluacion: null }];
  t.mock.method(sequelize, 'query', async (sql, options) => {
    assert.match(sql, /WHERE a.sesion_id = :sesionId/);
    assert.deepEqual(options.replacements, { sesionId: 'sesion-vigente' });
    assert.equal(options.transaction, transaction);
    return [sheets];
  });
  const service = new Workflow();
  const inspection={resultado_inspeccion:'SUBSANABLE',estibas_madera_presentes:false,observaciones_tecnicas:'Separar los sacos del suelo'};
  service.inspeccionCampo=async()=>inspection;
  const actor = { userId: 'usuario-empresa', userRole: 'EMPRESA_EXPORTADORA' };
  service.deEmpresa = async (id, user, tx) => {
    assert.equal(id, 'pre'); assert.equal(user, actor); assert.equal(tx, transaction);
    return { pre: { id, codigo_preoferta: 'PRE-1' } };
  };
  service.snapshots = async () => [{ evaluacion_fisica_id: physical.id, sesion_catacion_id: 'sesion-vigente', puede_decidir: false }];
  const result = await service.resultadosEmpresa('pre', actor);
  assert.deepEqual(result.analisis_fisico, physical);
  assert.deepEqual(result.catadores, sheets);
  assert.equal(result.puede_decidir, false);
  assert.deepEqual(result.inspeccion,inspection);
});

test('el informe rechaza usuarios de otro rol y no consulta resultados sin acceso a la empresa', async t => {
  t.mock.method(sequelize, 'transaction', async fn => fn({}));
  t.mock.method(sequelize, 'query', async () => assert.fail('No consultar resultados de una preoferta ajena'));
  const service = new Workflow();
  await assert.rejects(service.resultadosEmpresa('pre', { userRole: 'CATADOR' }), e => e.statusCode === 403);
  service.deEmpresa = async () => { throw Object.assign(new Error('Sin acceso a la preoferta'), { statusCode: 403 }); };
  await assert.rejects(service.resultadosEmpresa('pre', { userRole: 'EMPRESA_EXPORTADORA' }), e => e.statusCode === 403);
});

test('sin análisis ni catadores se muestran ausencias reales', async t => {
  t.mock.method(sequelize, 'transaction', async fn => fn({}));
  t.mock.method(sequelize, 'query', async () => assert.fail('No hay sesión que consultar'));
  const service = new Workflow();
  service.deEmpresa = async () => ({ pre: { id: 'pre' } });
  service.inspeccionCampo=async()=>null;
  service.snapshots = async () => [{ evaluacion_fisica_id: null, sesion_catacion_id: null, puede_decidir: false }];
  const result = await service.resultadosEmpresa('pre', {});
  assert.equal(result.analisis_fisico, null);
  assert.deepEqual(result.catadores, []);
});
