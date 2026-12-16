import test from 'node:test';

test('una preoferta en estado de laboratorio sin iniciar permite asignar el AT pendiente',()=>{
 const row={estado:'PENDIENTE_EVALUACION_LAB',asistente_tecnico_id:null,laboratorio_asignado_id:null,evaluacion_fisica_id:null,sesion_catacion_id:null};
 const flow=describeFlow(row);
 assert.equal(flow.puede_asignar_tecnico,true);
 assert.equal(flow.estado_flujo,'Pendiente de asignar AT');
 assert.equal(flow.puede_asignar_laboratorio,false);
 for(const progress of [{asistente_tecnico_id:'at'},{inspeccion_finca_id:'visita'},{laboratorio_asignado_id:'lab'},{evaluacion_fisica_id:'fisico'},{sesion_catacion_id:'catacion'}]){
  assert.equal(describeFlow({...row,...progress}).puede_asignar_tecnico,false,'No vuelve a asignación de campo cuando ya hay avances');
 }
});
import assert from 'node:assert/strict';
import Workflow, { describeFlow } from '../modules/preofertas/services/PreofertaWorkflowService.js';
import { sequelize } from '../config/database.js';
import CatadorService from '../modules/catadores/services/CatadorService.js';

const base = { estado: 'EN_INSPECCION_CAMPO', asistente_tecnico_id: 'at' };
test('el flujo distingue AT, laboratorio, análisis físico y resultados incompletos', () => {
  assert.match(describeFlow(base).estado_flujo, /Pendiente de laboratorio/);
  assert.equal(describeFlow(base).puede_asignar_laboratorio, true);
  const lab = { ...base, estado: 'PENDIENTE_EVALUACION_LAB', laboratorio_asignado_id: 'lab' };
  assert.match(describeFlow(lab).estado_flujo, /Pendiente de análisis físico/);
  const physical = { ...lab, evaluacion_fisica_id: 'ef' };
  assert.match(describeFlow(physical).estado_flujo, /Pendiente de catadores/);
  assert.equal(describeFlow(physical).puede_asignar_laboratorio, false);
  assert.equal(describeFlow(physical).puede_asignar_tecnico, false);
  assert.equal(describeFlow(lab).puede_asignar_tecnico, false);
  assert.equal(describeFlow({ estado: 'OFERTA_DIRECTA_ASIGNADA' }).puede_asignar_tecnico, true);
  const partial = describeFlow({ ...physical, catadores_total: 2, catadores_completados: 1, resultado_catacion: 90 });
  assert.equal(partial.puede_decidir, false);
  assert.equal(partial.estado_flujo, 'En catación · 1/2 resultados');
});

test('todos los catadores deben terminar y la empresa conserva la decisión de compra', () => {
  const row = { ...base, evaluacion_fisica_id: 'ef', catadores_total: 2, catadores_completados: 2,
    analisis_fisico_conforme: false, resultado_catacion: 70 };
  const complete = describeFlow(row);
  assert.equal(complete.puede_decidir, true);
  assert.equal(complete.puede_asignar_tecnico, false);
  assert.match(complete.estado_flujo, /Pendiente de publicación/);
  for (const estado of ['CONTRATADA', 'RECHAZADA_CALIDAD', 'CANCELADA', 'EXPIRADA', 'OFERTA_LIBRE', 'EN_NEGOCIACION']) {
    const closed = describeFlow({ ...row, estado });
    assert.equal(closed.puede_decidir, false);
    assert.equal(closed.puede_asignar_laboratorio, false);
  }
});

test('un promedio sin participantes asignados no habilita la compra', () => {
  assert.equal(describeFlow({ ...base, evaluacion_fisica_id: 'ef', resultado_catacion: 89 }).puede_decidir, false);
});

test('la decisión incompleta no escribe en la preoferta y una decisión válida conserva el ID', async () => {
  const original = sequelize.transaction;
  sequelize.transaction = async (callback) => callback({});
  try {
    const service = new Workflow();
    let updated;
    service.deEmpresa = async () => ({ pre: { update: async (input) => { updated = { id: 'misma-preoferta', ...input }; return updated; } } });
    service.snapshots = async () => [{ puede_decidir: false }];
    await assert.rejects(service.decidir('misma-preoferta', { decision: 'PUBLICAR', precio_kg_cop: 48000, empaque_kg: 70 }, {}), (e) => e.statusCode === 422);
    assert.equal(updated, undefined);
    service.snapshots = async () => [{ puede_decidir: true }];
    const result = await service.decidir('misma-preoferta', { decision: 'NO_PUBLICAR', motivo: 'Criterio comercial' }, {});
    assert.equal(result.id, 'misma-preoferta');
    assert.equal(result.estado, 'RECHAZADA_CALIDAD');
    assert.equal(result.motivo_decision, 'Criterio comercial');
  } finally { sequelize.transaction = original; }
});

test('rechaza mediciones ausentes, catadores duplicados y puntajes inválidos', async () => {
  const workflow = new Workflow();
  const cid = '22222222-2222-4222-8222-222222222222';
  await assert.rejects(workflow.registrarAnalisis('pre', {}, {}), (e) => e.statusCode === 422);
  await assert.rejects(workflow.asignarCatadores('pre', [cid, cid], {}), (e) => e.statusCode === 422);
  await assert.rejects(workflow.registrarCatacion('sesion', { puntuacion_catador: 101 }, { userRole: 'CATADOR' }), (e) => e.statusCode === 422);
  await assert.rejects(workflow.registrarCatacion('sesion', { puntuacion_catador: 85 }, { userRole: 'LABORATORIO' }), (e) => e.statusCode === 403);
});

test('el catálogo de catadores del laboratorio respeta la sesión y permite paginar', async () => {
  const original = sequelize.query;
  sequelize.query = async () => [[{ id: 'laboratorio-sesion' }]];
  try {
    const service = new CatadorService({ findAll: async ({ where, page, limit }) => {
      assert.equal(where.laboratorio_id, 'laboratorio-sesion');
      assert.equal(page, 2);
      assert.equal(limit, 100);
      return { rows: [], meta: { page: 2 } };
    } });
    const result = await service.getAll({ laboratorio_id: 'ajeno', page: 2, limit: 100 }, { userRole: 'LABORATORIO', userId: 'usuario' });
    assert.equal(result.meta.page, 2);
  } finally { sequelize.query = original; }
});

test('un análisis antiguo no recibe la asignación destinada al vigente', async () => {
  const original = sequelize.transaction;
  sequelize.transaction = async (callback) => callback({});
  try {
    const workflow = new Workflow();
    workflow.deLaboratorio = async () => ({ lab: { id: 'lab' } });
    workflow.snapshots = async () => [{ evaluacion_fisica_id: 'analisis-vigente' }];
    await assert.rejects(workflow.asignarCatadores('pre', ['22222222-2222-4222-8222-222222222222'],
      { userRole: 'LABORATORIO' }, 'analisis-anterior'), (e) => e.statusCode === 422 && e.message.includes('vigente'));
  } finally { sequelize.transaction = original; }
});
