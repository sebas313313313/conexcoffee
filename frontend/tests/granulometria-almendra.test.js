import test from 'node:test';
import assert from 'node:assert/strict';
import {calcularGranulometria} from '../src/features/laboratorio/lib/granulometria.js';

test('peso distribuido y porcentajes usan 270 g de almendra sana, no 350 g de pergamino analizado',()=>{
  const result=calcularGranulometria({peso_muestra_analizada_gramos:350,almendra_sana:270,malla_18_g:162,malla_17_g:108});
  assert.equal(result.base,270);assert.equal(result.pesoRegistrado,270);assert.equal(result.porcentaje(162),60);
  assert.equal(result.porcentaje(108),40);assert.equal(result.exceso,false);
  assert.equal(calcularGranulometria({peso_muestra_analizada_gramos:350,almendra_sana:270,malla_18_g:300}).exceso,true);
});
test('una hoja anterior mantiene sus gramos reales y advierte el exceso, sin reescalar mediciones al abrir',()=>{
  const old={peso_muestra_analizada_gramos:350,malla_18_porcentaje:60,malla_17_porcentaje:40};
  const result=calcularGranulometria({almendra_sana:270},old);
  assert.equal(result.pesoMalla(18),210);assert.equal(result.pesoMalla(17),140);assert.equal(result.exceso,true);
});
test('una hoja nueva recargada interpreta los porcentajes sobre la almendra sana registrada',()=>{
  const saved={peso_muestra_analizada_gramos:350,malla_18_porcentaje:60,malla_17_porcentaje:40,
    detalleAnalisisFisico:{almendra_sana:270,base_granulometria:'ALMENDRA_SANA'}};
  const result=calcularGranulometria({almendra_sana:270},saved);
  assert.equal(result.pesoMalla(18),162);assert.equal(result.pesoMalla(17),108);assert.equal(result.exceso,false);
});
test('las mallas menores sin desglose conservan su peso histórico y cero almendra no produce porcentajes infinitos',()=>{
  const result=calcularGranulometria({almendra_sana:270},{peso_muestra_analizada_gramos:350,menor_malla_14_porcentaje:10});
  assert.equal(result.pesoMenorSinDesglose,35);
  assert.equal(calcularGranulometria({},null).porcentaje(10),0);
});
