import test from 'node:test';
import assert from 'node:assert/strict';
import { sequelize } from '../config/database.js';
import PreofertaService from '../modules/preofertas/services/PreofertaService.js';
import InspeccionFincaService from '../modules/inspecciones_finca/services/InspeccionFincaService.js';

const empresaId = '11111111-1111-4111-8111-111111111111';
const tecnicoId = '22222222-2222-4222-8222-222222222222';
const otroId = '33333333-3333-4333-8333-333333333333';
const actor = { userId: 'usuario-empresa', userRole: 'EMPRESA_EXPORTADORA' };

async function withDatabase(run, { tecnicoActivo = true, preoferta = {}, tieneInspeccion = false, tieneAnalisis = false } = {}) {
  const originalQuery = sequelize.query;
  const originalTransaction = sequelize.transaction;
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  let saved;
  sequelize.transaction = async (callback) => callback(transaction);
  sequelize.query = async (sql) => {
    if (sql.includes('AS tiene_inspeccion')) return [[{ tiene_inspeccion:tieneInspeccion, tiene_analisis:tieneAnalisis }]];
    if (sql.includes('empresas_exportadoras')) return [[{ id: empresaId }]];
    if (sql.includes('caficultores')) return [[{ id: 'productor' }]];
    return [tecnicoActivo ? [{ id: tecnicoId }] : []];
  };
  const service = new PreofertaService({ findById: async (_id, options) => {
    assert.equal(options.transaction, transaction);
    return { empresa_aliada_asignada_id: empresaId, estado: 'OFERTA_DIRECTA_ASIGNADA',
      ...preoferta, update: async (payload, opts) => {
        assert.equal(opts.transaction, transaction);
        saved = payload;
        return payload;
      } };
  } });
  try { await run(service, () => saved); }
  finally { sequelize.query = originalQuery; sequelize.transaction = originalTransaction; }
}

test('asignar persiste el ID del AT y el estado de inspección juntos', async () => {
  await withDatabase(async (service, saved) => {
    await service.asignarTecnico('preoferta', tecnicoId, actor);
    assert.deepEqual(saved(), { asistente_tecnico_id: tecnicoId, estado: 'EN_INSPECCION_CAMPO' });
  });
});

test('preoferta de productor vinculado puede asignarse sin empresa aliada explícita', async () => {
  await withDatabase(async (service, saved) => {
    await service.asignarTecnico('preoferta', tecnicoId, actor);
    assert.equal(saved().asistente_tecnico_id, tecnicoId);
  }, { preoferta: { empresa_aliada_asignada_id: null, caficultor_id: 'productor' } });
});

test('solo una preoferta sin AT ni avances permite la asignación inicial sin reiniciar el estado', async () => {
  for (const asistente_tecnico_id of [null]) {
    await withDatabase(async (service, saved) => {
      await service.asignarTecnico('preoferta', tecnicoId, actor);
      assert.deepEqual(saved(), {
        asistente_tecnico_id: tecnicoId,
        estado: 'PENDIENTE_EVALUACION_LAB',
      });
    }, { preoferta: { estado: 'PENDIENTE_EVALUACION_LAB', asistente_tecnico_id } });
  }
});

test('un AT asignado queda fijo desde la primera asignación, incluso si se repite el mismo ID',async()=>{
  for(const estado of ['OFERTA_DIRECTA_ASIGNADA','EN_INSPECCION_CAMPO','PENDIENTE_EVALUACION_LAB']) {
    for(const asistente_tecnico_id of [tecnicoId,otroId])await withDatabase(async(service,saved)=>{
      await assert.rejects(service.asignarTecnico('preoferta',tecnicoId,actor),e=>e.statusCode===409 && /ya tiene un AT/.test(e.message));
      assert.equal(saved(),undefined);
    },{preoferta:{estado,asistente_tecnico_id}});
  }
});

test('una inspección o un avance de laboratorio bloquea asignar aunque falte el ID del AT en datos históricos',async()=>{
  for(const options of [{tieneInspeccion:true},{tieneAnalisis:true},{preoferta:{laboratorio_asignado_id:otroId}}]) {
    await withDatabase(async(service,saved)=>{
      await assert.rejects(service.asignarTecnico('preoferta',tecnicoId,actor),e=>e.statusCode===409);
      assert.equal(saved(),undefined);
    },options);
  }
});

test('ofertas libres, negociadas y cerradas no se devuelven a inspección al asignar', async () => {
  for (const estado of ['OFERTA_LIBRE', 'EN_NEGOCIACION', 'CONTRATADA', 'RECHAZADA_CALIDAD', 'EXPIRADA', 'CANCELADA']) {
    await withDatabase(async (service, saved) => {
      await assert.rejects(service.asignarTecnico('preoferta', tecnicoId, actor),
        (error) => error.statusCode === 422 && (estado !== 'OFERTA_LIBRE' || error.message.includes('Acepta primero')));
      assert.equal(saved(), undefined);
    }, { preoferta: { estado } });
  }
});

test('no asigna preofertas ajenas, técnicos ajenos/inactivos ni ofertas cerradas', async () => {
  for (const [options, status] of [
    [{ preoferta: { empresa_aliada_asignada_id: otroId } }, 403],
    [{ tecnicoActivo: false }, 422],
    [{ preoferta: { estado: 'CONTRATADA' } }, 422],
  ]) {
    await withDatabase(async (service, saved) => {
      await assert.rejects(service.asignarTecnico('preoferta', tecnicoId, actor), (e) => e.statusCode === status);
      assert.equal(saved(), undefined);
    }, options);
  }
});

test('rechaza un rol distinto y un técnico inválido', async () => {
  const service = new PreofertaService({});
  await assert.rejects(service.asignarTecnico('p', tecnicoId, { userRole: 'CAFICULTOR' }), (e) => e.statusCode === 403);
  await assert.rejects(service.asignarTecnico('p', 'nombre del técnico', actor), (e) => e.statusCode === 422);
});

test('listas del AT fuerzan el técnico autenticado aunque el cliente envíe otro ID', async () => {
  const original = sequelize.query;
  sequelize.query = async () => [[{ id: tecnicoId }]];
  try {
    for (const Service of [PreofertaService, InspeccionFincaService]) {
      const service = new Service({ findAll: async ({ where }) => {
        assert.equal(where.asistente_tecnico_id, tecnicoId);
        return { rows: [{ id: 'asignada' }], meta: {} };
      }, findFincasAsignadas: async (ids, tecnico) => {
        assert.deepEqual(ids, ['asignada']);
        assert.equal(tecnico, tecnicoId);
        return [{ id: 'asignada', finca_asignada: { id: 'finca', nombre_finca: 'Finca real', latitud: 2.4, longitud: -76.6 } }];
      } });
      const result = await service.getAll({ asistente_tecnico_id: otroId }, { userId: 'usuario-at', userRole: 'ASISTENTE_TECNICO' });
      assert.equal(result.data[0].id, 'asignada');
      if (Service === PreofertaService) { assert.equal(result.data[0].finca_asignada.nombre_finca, 'Finca real'); assert.equal(result.data[0].finca_asignada.longitud, -76.6); }
    }
  } finally { sequelize.query = original; }
});

test('un AT sin perfil activo no recibe preofertas ni inspecciones', async () => {
  const original = sequelize.query;
  sequelize.query = async () => [[]];
  try {
    for (const Service of [PreofertaService, InspeccionFincaService]) {
      const result = await new Service({}).getAll({}, { userId: 'sin-perfil', userRole: 'ASISTENTE_TECNICO' });
      assert.deepEqual(result.data, []);
    }
  } finally { sequelize.query = original; }
});
