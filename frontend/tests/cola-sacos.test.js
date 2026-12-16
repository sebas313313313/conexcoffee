import test from 'node:test';
import assert from 'node:assert/strict';
import {crearColaSacos,clavePrecinto,pesoSacoValido} from '../src/features/tecnico/lib/colaSacos.js';
const code=index=>`${index.toString(16).padStart(8,'0')}-1111-4111-8111-111111111111`;

test('200 lecturas se vinculan una vez, en orden y sin POST simultáneos',async()=>{
  const calls=[];let active=0,maxActive=0;
  const queue=crearColaSacos({maxPendientes:250,guardar:async codigo=>{
    active++;maxActive=Math.max(maxActive,active);calls.push(codigo);await Promise.resolve();active--;
    return {numero_saco_consecutivo:calls.length};
  }});
  for(let index=1;index<=200;index++) {
    assert.equal(queue.agregar(code(index)).aceptado,true);
    assert.equal(queue.agregar(`https://tunel.example.test/trazabilidad/${code(index)}`).motivo,'DUPLICADO');
  }
  const result=await queue.terminar();
  assert.equal(maxActive,1);assert.equal(calls.length,200);assert.equal(result.vinculados,200);assert.equal(result.pendientes,0);
  assert.deepEqual(calls,Array.from({length:200},(_,index)=>code(index+1)));
  assert.equal(result.recientes.length,20);
});
test('el cierre espera los registros pendientes y la cola avisa si está llena sin perder el QR rechazado',async()=>{
  let release;const gate=new Promise(resolve=>{release=resolve;});
  const calls=[];const queue=crearColaSacos({maxPendientes:2,guardar:async value=>{calls.push(value);await gate;return {};}});
  queue.agregar(code(1));queue.agregar(code(2));assert.equal(queue.agregar(code(3)).motivo,'LLENA');
  let closed=false;const finish=queue.terminar().then(()=>{closed=true;});
  await Promise.resolve();assert.equal(closed,false);assert.equal(queue.agregar(code(4)).motivo,'CERRADA');
  release();await finish;assert.deepEqual(calls,[code(1),code(2)]);assert.equal(closed,true);
});
test('un QR con error no se reintenta por cada fotograma; permite reintento explícito y conserva errores antiguos',async()=>{
  let attempts=0,failed;
  const failure=new Promise(resolve=>{failed=resolve;});
  const queue=crearColaSacos({guardar:async()=>{attempts++;if(attempts===1)throw Error('Precinto no disponible');return {numero_saco_consecutivo:1};},
    onChange:state=>{if(state.errores)failed();}});
  queue.agregar(code(1));await failure;
  assert.equal(queue.agregar(code(1)).motivo,'DUPLICADO');assert.equal(attempts,1);
  assert.equal(queue.snapshot().fallidos[0].error,'Precinto no disponible');
  assert.equal(queue.reintentar(code(1)),true);
  const result=await queue.terminar();assert.equal(result.vinculados,1);assert.equal(result.errores,0);assert.equal(attempts,2);
});
test('salir de la vista detiene las peticiones aún no enviadas',async()=>{
  let release;const gate=new Promise(resolve=>{release=resolve;});const calls=[];
  const queue=crearColaSacos({guardar:async value=>{calls.push(value);await gate;return {};}});
  queue.agregar(code(1));queue.agregar(code(2));queue.dispose();release();await queue.terminar();
  assert.deepEqual(calls,[code(1)]);assert.equal(queue.agregar(code(3)).motivo,'CERRADA');
});
test('normaliza enlaces y tokens, rechaza otros códigos y limita el peso a dos decimales',()=>{
  assert.equal(clavePrecinto(`https://host/trazabilidad/${code(10).toUpperCase()}/?x=1`),code(10));
  assert.equal(clavePrecinto(`px-${code(10)}`),`PX-${code(10)}`);
  for(const invalid of ['otro',`https://host/otra-ruta/${code(1)}`,''])assert.equal(clavePrecinto(invalid),null);
  assert.equal(pesoSacoValido('70.25'),true);
  for(const invalid of ['0','-1','70.001','1000','abc'])assert.equal(pesoSacoValido(invalid),false);
});
