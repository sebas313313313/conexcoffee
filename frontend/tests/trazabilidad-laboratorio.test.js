import test from 'node:test';
import assert from 'node:assert/strict';
import {perfilPublico} from '../src/features/trazabilidad/lib/laboratorio.js';
const axes=value=>['Fragancia','Aroma','Sabor','Acidez','Dulzor'].map(label=>({label,value}));

test('resultados pendientes o parciales nunca dibujan atributos como si fueran finales',()=>{
  assert.equal(perfilPublico(null).disponible,false);
  assert.equal(perfilPublico({estado:'EN_PROCESO',perfil_sensorial:{valoracion:axes(7)}}).disponible,false);
  assert.deepEqual(perfilPublico({estado:'COMPLETA',perfil_sensorial:{valoracion:axes(null)}}).datos,{});
});
test('radar completo respeta las escalas reales de valoración e intensidad y no transforma ausencias en cero',()=>{
  const catacion={estado:'COMPLETA',perfil_sensorial:{valoracion:axes(7),intensidad:axes(15)}};
  assert.equal(perfilPublico(catacion).max,9);assert.equal(perfilPublico(catacion).datos.Acidez,7);
  assert.equal(perfilPublico(catacion,'intensidad').max,15);assert.equal(perfilPublico(catacion,'intensidad').datos.Acidez,15);
  for(const value of [null,undefined,0,10,NaN,'7'])assert.equal(perfilPublico({estado:'COMPLETA',perfil_sensorial:{valoracion:axes(value)}}).disponible,false);
});
