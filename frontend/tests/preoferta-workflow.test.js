import test from 'node:test';
import assert from 'node:assert/strict';
import { empresaData, selectEmpresaData } from '../src/context/empresa/data.js';
import { laboratorioData, selectLaboratorioData } from '../src/context/laboratorio/data.js';
import { mapMuestraFisica, mapSesionSensorial, mapPreoferta } from '../src/context/mappers.js';
import { caficultorData, selectCaficultorData } from '../src/context/caficultor/data.js';

const empty = (definition) => Object.fromEntries(Object.keys(definition.endpoints).map((key) => [key, []]));

test('el detalle no usa otro productor o finca cuando la relación no está cargada',()=>{
 const result=mapPreoferta({id:'pre',caficultor_id:'real',finca_id:'finca-real'},{
  caficultores:[{id:'otro',nombres:'Productor ajeno',numero_documento:'otra-cedula',telefono_movil:'otro-telefono'}],
  fincas:[{id:'otra-finca',nombre_finca:'Finca ajena',caficultor_id:'otro'}],
 });
 assert.equal(result.caficultor.nombre,'Sin registrar');assert.equal(result.finca.nombre,'Sin registrar');
 assert.equal(result.caficultor.telefono,null);assert.equal(result.caficultor.correo,null);
 assert.equal(result.finca.cedula_numero,null);
});
test('domicilio del productor, ubicación de la finca, empresa y áreas mantienen sus fuentes reales',()=>{
 const result=mapPreoferta({id:'pre',caficultor_id:'real',finca_id:'finca'}, {
  caficultores:[{id:'real',nombres:'Nombre real',apellidos:'Apellido real',municipio:'Pitalito',departamento:'Huila',direccion:'Dirección del productor',correo_electronico:'real@example.test',numero_documento:'123'}],
  fincas:[{id:'finca',nombre_finca:'Finca real',municipio:'Piendamó',departamento:'Cauca',empresa_nombre:'Empresa real',historia_familiar:'Historia, no asociación',area_total_hectareas:10,area_cafe_hectareas:6,area_otros_cultivos_hectareas:0,area_protegida_hectareas:2}],
 });
 assert.equal(result.caficultor.municipio,'Pitalito');assert.equal(result.municipio,'Piendamó');
 assert.equal(result.caficultor.direccion,'Dirección del productor');assert.equal(result.caficultor.correo,'real@example.test');
 assert.equal(result.finca.asociacion,'Empresa real');assert.equal(result.finca.area_cafe_ha,6);assert.equal(result.finca.area_otros_cultivos_ha,0);
});

test('caficultor solo ve ofertas publicadas por empresa y ventas; ninguna etapa previa aparece como publicada',()=>{
  const pending=['OFERTA_DIRECTA_ASIGNADA','EN_INSPECCION_CAMPO','PENDIENTE_EVALUACION_LAB','OFERTA_LIBRE','EN_NEGOCIACION','RECHAZADA_CALIDAD','EXPIRADA','CANCELADA'];
  for(const estado of pending){
    const result=selectCaficultorData({...empty(caficultorData),rawPreofertas:[{id:'pre',estado}]});
    assert.equal(result.preofertas.length,1);
    assert.equal(result.ofertas.length,0);
    assert.notEqual(result.preofertas[0].estadoOferta,'Publicada');
  }
  for(const estado of ['OFERTA_PUBLICADA','CONTRATADA']){
    const result=selectCaficultorData({...empty(caficultorData),rawPreofertas:[{id:'pre',estado}]});
    assert.equal(result.ofertas.length,1);
    assert.equal(result.ofertas[0].estado,estado==='CONTRATADA'?'Vendida':'Publicada');
  }
  assert.equal(mapPreoferta({id:'sin-estado'}).estadoOferta,'No publicada');
});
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

test('la publicación incorpora la misma preoferta al catálogo sin que la empresa la compre', () => {
  for (const estado of ['PENDIENTE_EVALUACION_LAB', 'OFERTA_PUBLICADA', 'CONTRATADA', 'RECHAZADA_CALIDAD']) {
    const result = selectEmpresaData({ ...empty(empresaData), rawPreofertas: [{ ...pre, estado }] });
    assert.equal(result.preofertas.length, 1);
    assert.equal(result.ofertas.length, ['OFERTA_PUBLICADA','CONTRATADA'].includes(estado) ? 1 : 0);
    if (result.ofertas.length) assert.equal(result.ofertas[0].id, pre.id);
  }
});

test('el estado del flujo y las acciones autorizadas llegan a la tabla de empresa', () => {
  const result = selectEmpresaData({ ...empty(empresaData), rawPreofertas: [{ ...pre,
    estado_flujo: 'En catación · 1/2 resultados', puede_decidir: false, puede_asignar_laboratorio: false }] });
  assert.equal(result.preofertas[0].estadoFlujo, 'En catación · 1/2 resultados');
  assert.equal(result.preofertas[0].puedeDecidir, false);
  assert.equal(result.preofertas[0].puedeAsignarLaboratorio, false);
  assert.equal(result.preofertas[0].puedeAsignarTecnico, false);
});

test('empresa usa el promedio del flujo vigente sin tomar una sesión ajena ni inventar SCA', () => {
  const foreign = [{ id: 'otra', puntuacion_sca_global: 95 }];
  assert.equal(mapPreoferta({ id: 'sin-evaluar' }, { sesiones: foreign }).puntaje_sca, null);
  const partial = mapPreoferta({ ...pre, resultado_catacion: '76.18', catadores_total: 3,
    catadores_completados: 1, puede_decidir: false }, { sesiones: foreign });
  assert.equal(partial.puntaje_sca, 76.18);
  assert.equal(partial.puedeAsignarTecnico, false);
  assert.equal(partial.puedeDecidir, false);
  const complete = mapPreoferta({ ...pre, resultado_catacion: '82.5', catadores_total: 3,
    catadores_completados: 3, puede_decidir: true });
  assert.equal(complete.puntaje_sca, 82.5);
  assert.equal(complete.puedeDecidir, true);
  assert.equal(complete.puedeAsignarTecnico, false);
  assert.equal(mapPreoferta({ ...pre, resultado_catacion: null, puntaje_sca: 90 }).puntaje_sca, null);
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
  const saved = mapSesionSensorial({ id: 's', mi_puntuacion: 0, estado: 'En Proceso', detalle_evaluacion: { grupos: [] } });
  assert.equal(saved.estado, 'Completada');
  assert.equal(saved.puntuacionTotal, '0.00');
  assert.deepEqual(saved.detalle_evaluacion, { grupos: [] });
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
