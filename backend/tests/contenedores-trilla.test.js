import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLoad,trillaState } from '../modules/logistica_empresa/LogisticaService.js';
import Containers from '../modules/logistica_empresa/ContenedorService.js';
import EvaluacionFisicaService from '../modules/evaluaciones_fisicas/services/EvaluacionFisicaService.js';

test('la capacidad admite el excelso exacto y rechaza sobrecarga con precisión decimal',()=>{
  assert.doesNotThrow(()=>validateLoad(800,0,[800]));
  assert.doesNotThrow(()=>validateLoad(1,0.1,[0.2,0.7]));
  assert.throws(()=>validateLoad(800,0,[800.01]),e=>e.statusCode===409);
  assert.throws(()=>validateLoad(800,400,[401]),e=>e.statusCode===409);
});

test('solo una trilla consolidada con el informe aprobado vigente queda disponible',()=>{
  assert.equal(trillaState({}), 'pendiente');
  assert.equal(trillaState({trilla_id:'t'}),'en_evaluacion');
  assert.equal(trillaState({trilla_id:'t',informe_id:'e',es_conforme:false,estado_trilla:'consolidado',evaluacion_id:'e'}),'rechazado');
  assert.equal(trillaState({trilla_id:'t',informe_id:'e-nuevo',es_conforme:true,estado_trilla:'consolidado',evaluacion_id:'e-viejo'}),'aprobado');
  assert.equal(trillaState({trilla_id:'t',informe_id:'e',es_conforme:true,estado_trilla:'consolidado',evaluacion_id:'e'}),'consolidado');
});

test('el contrato de edición no acepta carga o propietario fabricados por el navegador',()=>{
  const service=new Containers({});
  const original={codigo_contenedor:'CONT-1',broker_destino_id:'11111111-1111-4111-8111-111111111111',
    pais_destino:'Alemania',puerto_destino:'Hamburgo',puerto_embarque_colombia:'Buenaventura',capacidad_total_kg:1000,
    fecha_apertura:'2026-11-27',fecha_cierre_reservas:'2026-12-01',fecha_estimada_zarpe:'2026-12-10'};
  const edited=service.clean({cantidad_cafe_kg:1,ofertas_asignadas:[{peso_kg:1}],empresa_exportadora_id:'ajena',fecha_cierre_estimada:'2026-12-05'},original);
  assert.equal(edited.fecha_cierre_reservas,'2026-12-05');
  assert.equal(Object.hasOwn(edited,'ofertas_asignadas'),false);
  assert.equal(Object.hasOwn(edited,'empresa_exportadora_id'),false);
  assert.throws(()=>service.clean({capacidad_total_kg:-1},original),e=>e.statusCode===422);
  assert.throws(()=>service.clean({fecha_cierre_estimada:'2026-11-01'},original),e=>e.statusCode===422);
});

test('crear interpreta los puertos de los selectores y requiere un broker real',()=>{
  const service=new Containers({});
  const input={codigo:'CONT-2',broker_destino_id:'11111111-1111-4111-8111-111111111111',
    pais_origen:'Colombia (Puerto Santa Marta)',pais_destino:'Alemania (Puerto de Hamburgo)',capacidad_total_kg:800,
    fecha_apertura:'2026-11-27',fecha_cierre_estimada:'2026-12-01',fecha_envio:'2026-12-10'};
  const result=service.clean(input);
  assert.equal(result.pais_destino,'Alemania');
  assert.equal(result.puerto_embarque_colombia,'Santa Marta');
  assert.equal(result.puerto_destino,'Hamburgo');
  assert.throws(()=>service.clean({...input,broker_destino_id:'Nombre del broker'}),e=>e.statusCode===422);
});

test('el endpoint genérico de análisis no puede fabricar un informe vinculado a una trilla',async()=>{
  await assert.rejects(new EvaluacionFisicaService({}).create({trilla_id:'11111111-1111-4111-8111-111111111111'}),
    e=>e.statusCode===422&&e.message.includes('recepción de trilla'));
});
