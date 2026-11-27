import test from 'node:test';
import assert from 'node:assert/strict';
import { seleccionarContenedoresTrilla, resolverLoteTrilla, validarRecepcion, validarPreparacion } from '../src/context/empresa/modeloTrilla.js';
import { crearTrillaDemo } from '../src/context/empresa/trillaDemo.js';

const laboratorio = { id: 'lab-1', nombre_laboratorio: 'Laboratorio aliado', activo: true };
const contenedor = { id: 'c-1', empresa_exportadora_id: 'empresa-1', estado: 'LLENO_CERRADO', codigo_contenedor: 'CONT-01' };
const pedido = { id: 'p-1', contenedor_id: 'c-1', preoferta_id: 'o-1', estado: 'ANTICIPO_PAGADO_RESERVADO', total_kilos: '100' };
const datos = {
  empresaId: 'empresa-1', contenedores: [contenedor], pedidos: [pedido], pagos: [],
  preofertas: [{ id: 'o-1', codigo_preoferta: 'EMP-001', caficultor_id: 'f-1' }, { id: 'o-2', codigo_preoferta: 'EMP-002' }],
  caficultores: [{ id: 'f-1', nombres: 'Ana', apellidos: 'Pérez', numero_documento: '123' }], fincas: [], variedades: [],
};
const lote = { clave: 'c-1:o-1', ofertaId: 'o-1', codigo: 'EMP-001' };
const recepcion = { fecha: '2026-11-18T10:00:00Z', laboratorioId: 'lab-1', pesoRecibido: 125 };
const evaluacion = {
  id: 'ev-1', preoferta_id: 'o-1', laboratorio_id: 'lab-1', etapa: 'FASE_2_TRILLADORA_DESTINO',
  fecha_analisis: '2026-11-18T11:00:00Z', es_conforme: true,
};
const resolver = (registro = { recepcion }, informes = [evaluacion]) => resolverLoteTrilla(lote, registro, informes, [laboratorio]);

test('limita la lista a la empresa y a contenedores listos, con lotes realmente vendidos', () => {
  const resultado = seleccionarContenedoresTrilla({ ...datos, contenedores: [contenedor,
    { ...contenedor, id: 'ajeno', empresa_exportadora_id: 'empresa-2' },
    { ...contenedor, id: 'abierto', estado: 'ABIERTO_RECOLECCION' },
    { ...contenedor, id: 'enviado', estado: 'ZARPADO_EN_TRANSITO' },
  ] });
  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].lotes.length, 1);
  assert.equal(resultado[0].lotes[0].caficultor, 'Ana Pérez');
  assert.equal(resultado[0].lotes[0].kilosVendidos, 100);
});

test('agrupa compras del mismo lote dentro del contenedor sin duplicar filas', () => {
  const resultado = seleccionarContenedoresTrilla({ ...datos, pedidos: [pedido, { ...pedido, id: 'p-2', total_kilos: 50 }] });
  assert.equal(resultado[0].lotes.length, 1);
  assert.equal(resultado[0].lotes[0].kilosVendidos, 150);
});

test('excluye pedidos impagados, cancelados, reembolsados y sustituidos', () => {
  for (const estado of ['PENDIENTE_ANTICIPO_30', 'CANCELADO', 'REEMBOLSADO', 'LOTE_SUSTITUIDO']) {
    const resultado = seleccionarContenedoresTrilla({ ...datos, pedidos: [{ ...pedido, estado }] });
    assert.equal(resultado.length, 0, estado);
  }
  assert.equal(seleccionarContenedoresTrilla({ ...datos, pedidos: [{ ...pedido, estado: 'CANCELADO' }],
    pagos: [{ pedido_id: pedido.id, estado_pago: 'EXITOSO', monto_usd: 30 }] }).length, 0);
});

test('reconoce el pago confirmado aunque el estado del pedido no se haya actualizado', () => {
  const resultado = seleccionarContenedoresTrilla({ ...datos, pedidos: [{ ...pedido, estado: 'PENDIENTE_ANTICIPO_30' }],
    pagos: [{ pedido_id: pedido.id, estado_pago: 'EXITOSO', monto_usd: '30' }] });
  assert.equal(resultado.length, 1);
});

test('una evaluación inicial, ajena o anterior a la recepción no habilita trilla', () => {
  assert.equal(resolver({}).estado, 'pendiente');
  for (const cambios of [
    { etapa: 'FASE_1_FINCA_MUESTRA' }, { laboratorio_id: 'otro-lab' }, { preoferta_id: 'otra-oferta' },
    { fecha_analisis: '2026-11-17T10:00:00Z' }, { es_conforme: null },
  ]) assert.equal(resolver({ recepcion }, [{ ...evaluacion, ...cambios }]).estado, 'en_evaluacion');
});

test('usa el informe vigente y distingue aprobación de rechazo', () => {
  assert.equal(resolver().estado, 'aprobado');
  assert.equal(resolver().laboratorio, 'Laboratorio aliado');
  assert.equal(resolver({ recepcion }, [evaluacion,
    { ...evaluacion, id: 'ev-2', fecha_analisis: '2026-11-18T12:00:00Z', es_conforme: false }]).estado, 'rechazado');
});

test('solo conserva la preparación autorizada por el mismo informe aprobado', () => {
  const registro = { recepcion, preparacion: { evaluacionId: 'ev-1', estado: 'consolidado' } };
  assert.equal(resolver(registro).estado, 'consolidado');
  assert.equal(resolver(registro, [{ ...evaluacion, es_conforme: false }]).estado, 'rechazado');
  assert.equal(resolver(registro, [{ ...evaluacion, id: 'ev-2' }]).estado, 'aprobado');
});

test('valida peso recibido y laboratorio activo', () => {
  assert.equal(validarRecepcion(recepcion, [laboratorio]), null);
  for (const pesoRecibido of [0, -1, 'abc', Infinity]) assert.ok(validarRecepcion({ ...recepcion, pesoRecibido }, [laboratorio]));
  assert.ok(validarRecepcion(recepcion, [{ ...laboratorio, activo: false }]));
  assert.ok(validarRecepcion({ ...recepcion, laboratorioId: 'ajeno' }, [laboratorio]));
});

test('bloquea inicio sin aprobación, malla, norma o empaque admitido', () => {
  const aprobado = resolver();
  const form = { malla: '16', norma: 'Especificación acordada', empaqueKg: '25', excelsoKg: '', pasillasKg: '' };
  assert.equal(validarPreparacion(aprobado, form), null);
  assert.ok(validarPreparacion({ ...aprobado, estado: 'rechazado' }, form));
  for (const cambios of [{ malla: '' }, { malla: '16.5' }, { norma: ' ' }, { empaqueKg: '30' }]) {
    assert.ok(validarPreparacion(aprobado, { ...form, ...cambios }));
  }
  assert.ok(validarPreparacion(aprobado, form, true));
});

test('consolidación exige pesos válidos sin superar el recibido, sin inventar rendimiento', () => {
  const form = { malla: 16, norma: 'Especificación acordada', empaqueKg: 25, excelsoKg: 100, pasillasKg: 0 };
  assert.equal(validarPreparacion(resolver(), form, true), null);
  for (const cambios of [{ excelsoKg: 126 }, { pasillasKg: 30 }, { pasillasKg: '' }, { pasillasKg: -1 }, { excelsoKg: NaN }]) {
    assert.ok(validarPreparacion(resolver(), { ...form, ...cambios }, true));
  }
  assert.equal(Object.hasOwn(resolver(), 'rendimiento'), false);
});

test('el escenario de prueba cubre los seis estados con contenedores y lotes ficticios', () => {
  const demo = crearTrillaDemo();
  const estados = demo.contenedores.flatMap((contenedor) => contenedor.lotes.map((item) =>
    resolverLoteTrilla(item, demo.borradoresIniciales[item.clave], demo.evaluaciones, demo.laboratorios).estado));
  assert.equal(demo.contenedores.length, 2);
  assert.deepEqual(estados, ['pendiente', 'en_evaluacion', 'aprobado', 'rechazado', 'en_trilla', 'consolidado']);
  assert.ok(demo.contenedores.every((item) => item.id.startsWith('demo-')));
});

test('un borrador nulo o un informe de fecha inválida no rompe ni autoriza la interfaz', () => {
  assert.equal(resolverLoteTrilla(lote, null).estado, 'pendiente');
  assert.equal(resolver({ recepcion }, [{ ...evaluacion, fecha_analisis: 'invalid' }]).estado, 'en_evaluacion');
});
