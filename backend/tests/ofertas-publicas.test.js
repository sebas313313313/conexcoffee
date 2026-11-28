import test from 'node:test';
import assert from 'node:assert/strict';
import Ofertas, {validateSacks,sameDestination} from '../modules/preofertas/services/OfertasPublicasService.js';

test('solo admite sacos enteros positivos dentro del stock y no acepta conversiones ambiguas',()=>{
  for(const value of [0,-1,1.5,NaN,Infinity,'2',null])assert.throws(()=>validateSacks(value,10),e=>e.statusCode===422);
  assert.equal(validateSacks(2,2),2);
  assert.throws(()=>validateSacks(3,2),e=>e.statusCode===409);
});
test('el destino compara países y puertos sin diferencias de mayúsculas, tildes o espacios',()=>{
  assert.equal(sameDestination(' PAÍS  A ','país a'),true);
  assert.equal(sameDestination('Hamburgo','Bremen'),false);
});
test('un rol distinto del comprador no puede comprar',async()=>{
  await assert.rejects(new Ofertas().comprar('pre',{cantidad_sacos:1},{userRole:'EMPRESA_EXPORTADORA'}),e=>e.statusCode===403);
});
