import test from 'node:test';
import assert from 'node:assert/strict';
import { empresaData, selectEmpresaData } from '../src/context/empresa/data.js';
import { laboratorioData, selectLaboratorioData } from '../src/context/laboratorio/data.js';
import { mapMuestraFisica, mapSesionSensorial } from '../src/context/mappers.js';

const empty = (definition) => Object.fromEntries(Object.keys(definition.endpoints).map((key) => [key, []]));
const pre = { id: 'pre', codigo_preoferta: 'PRE-TEST', asistente_tecnico_id: 'at', laboratorio_asignado_id: 'lab', estado: 'PENDIENTE_EVALUACION_LAB' };

test('asignar laboratorio crea una tarea pendiente sin inventar un análisis físico', () => {
  const pending = selectLaboratorioData({ ...empty(laboratorioData), rawPreofertas: [pre] });
  assert.equal(pending.preofertasAsignadas[0].id, pre.id);
  assert.deepEqual(pending.analisisFisicos, []);
  const saved = selectLaboratorioData({ ...empty(laboratorioData), rawPreofertas: [pre],
    rawEvaluacionesFisicas: [{ id: 'ef', preoferta_id: pre.id, laboratorio_id: 'lab', etapa: 'FASE_1_FINCA_MUESTRA', es_conforme: true }] });
  assert.equal(saved.preofertasAsignadas.length, 0);
  assert.equal(saved.analisisFisicos[0].preoferta_id, pre.id);
});

test('la compra incorpora la misma preoferta al catálogo; evaluar o no comprar no la publica', () => {
  for (const estado of ['PENDIENTE_EVALUACION_LAB', 'CONTRATADA', 'RECHAZADA_CALIDAD']) {
    const result = selectEmpresaData({ ...empty(empresaData), rawPreofertas: [{ ...pre, estado }] });
    assert.equal(result.preofertas.length, 1);
    assert.equal(result.ofertas.length, estado === 'CONTRATADA' ? 1 : 0);
    if (result.ofertas.length) assert.equal(result.ofertas[0].id, pre.id);
  }
});

test('el estado del flujo y las acciones autorizadas llegan a la tabla de empresa', () => {
  const result = selectEmpresaData({ ...empty(empresaData), rawPreofertas: [{ ...pre,
    estado_flujo: 'En catación · 1/2 resultados', puede_decidir: false, puede_asignar_laboratorio: false }] });
  assert.equal(result.preofertas[0].estadoFlujo, 'En catación · 1/2 resultados');
  assert.equal(result.preofertas[0].puedeDecidir, false);
  assert.equal(result.preofertas[0].puedeAsignarLaboratorio, false);
});

test('una sesión sin resultado no muestra un puntaje ficticio y el catador ve su nota individual', () => {
  const pending = mapSesionSensorial({ id: 's', puntuacion_sca_global: null });
  assert.equal(pending.puntaje, 'Pendiente');
  assert.equal(pending.puntuacionTotal, null);
  assert.equal(mapSesionSensorial({ id: 's', mi_puntuacion: null, puntuacion_sca_global: 85 }).puntaje, 'Pendiente');
  const own = mapSesionSensorial({ id: 's', mi_puntuacion: 86, puntuacion_sca_global: 85,
    estado: 'Completada', aprobado_para_exportacion: true });
  assert.equal(own.puntajeTotal, 86);
  assert.equal(own.estado, 'Completada');
  assert.equal(mapMuestraFisica({ id: 'ef' }, { sesiones: [{ evaluacion_fisica_id: 'ef', puntuacion_sca_global: null }] }).puntaje_sca, null);
});

test('el análisis recargado entrega al formulario sus defectos y pesos por malla', () => {
  const detail = { almendra: 280, almendra_sana: 270, negro: 2.5, malla_18_g: 210 };
  const mapped = mapMuestraFisica({ id: 'ef', detalle_analisis_fisico: detail, malla_18_porcentaje: 60 });
  assert.deepEqual(mapped.detalleAnalisisFisico, detail);
  assert.equal(mapped.malla_18_porcentaje, 60);
});

test('el selector muestra activos del laboratorio y recupera las asignaciones guardadas', () => {
  const result = selectLaboratorioData({ ...empty(laboratorioData), rawPreofertas: [{ ...pre,
    evaluacion_fisica_id: 'ef', catador_ids: ['cat-1'] }],
    rawCatadores: [{ id: 'cat-1', laboratorio_id: 'lab', nombres: 'Ana', activo: true },
      { id: 'cat-2', laboratorio_id: 'lab', nombres: 'Luis', activo: false },
      { id: 'cat-3', laboratorio_id: 'otro-lab', nombres: 'Eva', activo: true }],
    rawEvaluacionesFisicas: [{ id: 'ef', preoferta_id: 'pre', laboratorio_id: 'lab' },
      { id: 'ef-anterior', preoferta_id: 'pre', laboratorio_id: 'lab' }] });
  const allowed = result.catadores.filter((c) => c.activo && c.laboratorio_id === 'lab');
  assert.deepEqual(allowed.map((c) => c.id), ['cat-1']);
  assert.deepEqual(result.analisisFisicos[0].catador_ids, ['cat-1']);
  assert.equal(result.analisisFisicos[0].puedeAsignarCatadores, true);
  assert.equal(result.analisisFisicos[1].puedeAsignarCatadores, false);
});
