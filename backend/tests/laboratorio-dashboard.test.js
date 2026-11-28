import test from 'node:test';
import assert from 'node:assert/strict';
import EvaluacionFisicaService from '../modules/evaluaciones_fisicas/services/EvaluacionFisicaService.js';
import { sequelize } from '../config/database.js';

test('el listado del laboratorio entrega el origen real sin ampliar el alcance a otro laboratorio', async (t) => {
  const calls = [];
  t.mock.method(sequelize, 'query', async (sql, options) => {
    calls.push({ sql, ...options });
    return calls.length === 1 ? [[{ id: 'lab-propio' }]] : [[{
      id: 'ef-1', finca_origen: 'La Palma', caficultor_origen: 'Ana Pérez', variedad_origen: 'Castillo',
    }]];
  });
  const meta = { totalRecords: 2 };
  const service = new EvaluacionFisicaService({ findAll: async ({ where }) => {
    assert.equal(where.laboratorio_id, 'lab-propio');
    return { rows: [{ id: 'ef-1', toJSON: () => ({ id: 'ef-1', codigo_analisis: 'EF-001' }) }, { id: 'ef-2' }], meta };
  } });
  const result = await service.getAll({ laboratorio_id: 'lab-ajeno' }, { userRole: 'LABORATORIO', userId: 'usuario' });
  assert.equal(result.meta, meta);
  assert.equal(result.data[0].finca_origen, 'La Palma');
  assert.equal(result.data[0].codigo_analisis, 'EF-001');
  assert.equal(result.data[1].finca_origen, null);
  assert.deepEqual(calls[1].replacements, { ids: ['ef-1', 'ef-2'], laboratorioId: 'lab-propio' });
  assert.match(calls[1].sql, /LEFT JOIN cosechas.preofertas/);
  assert.match(calls[1].sql, /e.laboratorio_id = :laboratorioId/);
});
