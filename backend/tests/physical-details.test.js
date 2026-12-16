import test from 'node:test';
import assert from 'node:assert/strict';
import { physicalDetails } from '../modules/evaluaciones_fisicas/physicalDetails.js';
import EvaluacionFisicaService from '../modules/evaluaciones_fisicas/services/EvaluacionFisicaService.js';

const input = { peso_muestra_analizada_gramos: 350, malla_18_porcentaje: 60, malla_17_porcentaje: 40,
  detalleAnalisisFisico: { peso_total: '1000', almendra: '280', almendra_sana: '270', negro: '2.5',
    segundo_grupo_g: '3', malla_18_g: '162', malla_17_g: '108' } };

test('las tres fases conservan pesos, defectos y granulometría para guardar y recargar', () => {
  const result = physicalDetails(input);
  assert.equal(result.malla_18_porcentaje, 60);
  assert.deepEqual(result.detalle_analisis_fisico, { peso_total: 1000, almendra: 280, almendra_sana: 270,
    negro: 2.5, segundo_grupo_g: 3, malla_18_g: 162, malla_17_g: 108 });
  assert.deepEqual(physicalDetails({ ...input, detalleAnalisisFisico: undefined,
    detalle_analisis_fisico: result.detalle_analisis_fisico }), result);
});

test('granulometría se limita a la almendra sana aunque el peso inicial analizado sea mayor',()=>{
  assert.throws(()=>physicalDetails({...input,detalleAnalisisFisico:{almendra:280,almendra_sana:270,malla_18_g:200,malla_17_g:100}}),
    error=>error.statusCode===422 && /almendra sana/.test(error.message));
  const result=physicalDetails({...input,detalleAnalisisFisico:{...input.detalleAnalisisFisico,base_granulometria:'ALMENDRA_SANA'}});
  assert.equal(result.detalle_analisis_fisico.base_granulometria,'ALMENDRA_SANA');
  assert.throws(()=>physicalDetails({detalleAnalisisFisico:{almendra_sana:0,base_granulometria:'ALMENDRA_SANA'}}),/mayor a cero/);
  assert.throws(()=>physicalDetails({detalleAnalisisFisico:{almendra_sana:270,base_granulometria:'OTRA'}}),/base de la granulometría/);
});

test('rechaza pesos incoherentes y porcentajes fuera de rango', () => {
  for (const invalid of [
    { ...input, malla_18_porcentaje: 101 },
    { ...input, malla_18_porcentaje: 70 },
    { ...input, detalleAnalisisFisico: { almendra: 100, almendra_sana: 150 } },
    { ...input, detalleAnalisisFisico: { peso_total: 100 } },
    { ...input, detalleAnalisisFisico: { malla_18_g: 400 } },
    { ...input, detalleAnalisisFisico: { negro: -1 } },
  ]) assert.throws(() => physicalDetails(invalid), (error) => error.statusCode === 422);
});

test('editar usa el mismo contrato de detalle y no borra datos en cambios sin mediciones', () => {
  const service = new EvaluacionFisicaService({});
  const payload = service.normalize(input);
  assert.equal(payload.detalle_analisis_fisico.almendra_sana, 270);
  assert.equal(Object.hasOwn(payload, 'detalleAnalisisFisico'), false);
  assert.deepEqual(physicalDetails({ es_conforme: false }), {});
});
