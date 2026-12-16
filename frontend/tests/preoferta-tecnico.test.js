import test from 'node:test';
import assert from 'node:assert/strict';
import { selectTecnicoData } from '../src/context/tecnico/data.js';
import { selectEmpresaData, empresaData } from '../src/context/empresa/data.js';

const preoferta = { id: 'pre-1', codigo_preoferta: 'PRE-001', asistente_tecnico_id: 'at-1',
  finca_id: 'finca-1', caficultor_id: 'caf-1', estado: 'EN_INSPECCION_CAMPO' };
const sources = { rawInspecciones: [], rawPreofertas: [preoferta], rawTecnicos: [],
  rawFincas: [{ id: 'finca-1', nombre_finca: 'El Roble', municipio: 'Popayán' }],
  rawCaficultores: [{ id: 'caf-1', nombres: 'Ana', apellidos: 'Pérez' }], rawLotes: [] };

test('una asignación guardada aparece en visitas pendientes con su preoferta y AT', () => {
  const { visitas } = selectTecnicoData(sources);
  assert.equal(visitas.length, 1);
  assert.equal(visitas[0].preoferta_id, 'pre-1');
  assert.equal(visitas[0].asistente_tecnico_id, 'at-1');
  assert.equal(visitas[0].finca, 'El Roble');
  assert.equal(visitas[0].caficultor, 'Ana Pérez');
  assert.equal(visitas[0].estado, 'Pendiente');
});

test('preofertas sin asignar o fuera de inspección no aparecen como pendientes', () => {
  for (const changes of [{ asistente_tecnico_id: null }, { estado: 'CONTRATADA' }]) {
    assert.deepEqual(selectTecnicoData({ ...sources, rawPreofertas: [{ ...preoferta, ...changes }] }).visitas, []);
  }
});

test('una preoferta en laboratorio sin inspección también aparece al AT asignado', () => {
  const { visitas } = selectTecnicoData({ ...sources,
    rawPreofertas: [{ ...preoferta, estado: 'PENDIENTE_EVALUACION_LAB' }] });
  assert.equal(visitas[0].preoferta_id, preoferta.id);
  assert.equal(visitas[0].estado, 'Pendiente');
});

test('la empresa muestra el estado real y solo permite asignar en los estados admitidos', () => {
  const empty = Object.fromEntries(Object.keys(empresaData.endpoints).map((key) => [key, []]));
  for (const [estado, etiqueta, puedeAsignar] of [
    ['OFERTA_DIRECTA_ASIGNADA', 'Pendiente', true],
    ['EN_INSPECCION_CAMPO', 'Asignada', true],
    ['PENDIENTE_EVALUACION_LAB', 'En evaluación de laboratorio', true],
    ['OFERTA_LIBRE', 'Oferta libre', false],
    ['EN_NEGOCIACION', 'En negociación', false],
    ['CONTRATADA', 'Aprobada', false],
    ['RECHAZADA_CALIDAD', 'Rechazada', false],
    ['EXPIRADA', 'Expirada', false],
    ['CANCELADA', 'Cancelada', false],
  ]) {
    const data = selectEmpresaData({ ...empty, ...sources, rawPreofertas: [{ ...preoferta, estado, asistente_tecnico_id:null }] });
    assert.equal(data.preofertas[0].estado, etiqueta, estado);
    assert.equal(data.preofertas[0].puedeAsignarTecnico, puedeAsignar, estado);
  }
});

test('la empresa no permite reasignar AT, incluso con un permiso antiguo o una inspección sin ID de técnico',()=>{
  const empty=Object.fromEntries(Object.keys(empresaData.endpoints).map(key=>[key,[]]));
  for(const flags of [{asistente_tecnico_id:'at-1'},{asistente_tecnico_id:null,inspeccion_finca_id:'visita-1'}]) {
    const data=selectEmpresaData({...empty,...sources,rawPreofertas:[{...preoferta,...flags,puede_asignar_tecnico:true}]});
    assert.equal(data.preofertas[0].puedeAsignarTecnico,false);
  }
});

test('una inspección completada quita el pendiente; la de otro AT no lo oculta', () => {
  const inspeccion = { id: 'ins-1', preoferta_id: 'pre-1', asistente_tecnico_id: 'at-1' };
  const result = selectTecnicoData({ ...sources, rawInspecciones: [inspeccion] });
  assert.equal(result.visitas.filter((v) => v.estado === 'Pendiente').length, 0);
  const reasignada = selectTecnicoData({ ...sources,
    rawInspecciones: [{ ...inspeccion, asistente_tecnico_id: 'at-anterior' }] });
  assert.equal(reasignada.visitas.filter((v) => v.estado === 'Pendiente').length, 1);
});

test('recargar en empresa conserva el nombre del AT a partir de su ID persistido', () => {
  const empty = Object.fromEntries(Object.keys(empresaData.endpoints).map((key) => [key, []]));
  const data = selectEmpresaData({ ...empty, ...sources,
    rawTecnicos: [{ id: 'at-1', nombres: 'Luis', apellidos: 'Gómez' }] });
  assert.equal(data.preofertas[0].asistente_tecnico_id, 'at-1');
  assert.equal(data.preofertas[0].tecnico_asignado, 'LUIS GÓMEZ');
  assert.equal(data.preofertas[0].estado, 'Asignada');
});
