import test from 'node:test';
import assert from 'node:assert/strict';
import Service from '../modules/sesiones_catacion/services/SesionCatacionService.js';
import {createGroups,groupedDetail} from '../../frontend/src/features/catador/lib/groupedCupping.js';
const id='11111111-1111-4111-8111-111111111111',sample='22222222-2222-4222-8222-222222222222',catador='33333333-3333-4333-8333-333333333333';
const actor={id,rol_principal:'CATADOR'};
const payload=()=>{const detail=groupedDetail(createGroups().map(group=>({...group,confirmadas:[0,1,2,3,4,5,6,7,8]})));return {puntuacion_catador:detail.grupos[0].puntuacion,conclusion_catador:'',detalle_evaluacion:detail};};
function setup(assigned=true){
 const calls=[],tx={};
 const db={transaction:async run=>run(tx),query:async(sql,options)=>{
  calls.push({sql,options});assert.equal(options.transaction,tx);
  if(sql.includes('FROM personas.catadores'))return [[{catador_id:catador,laboratorio_id:id,empresa_id:id}]];
  if(sql.includes('SELECT m.sesion_id'))return [[{sesion_id:id,preoferta_id:id,numero_muestra:2}]];
  if(sql.startsWith('SELECT id,estado FROM cosechas.preofertas'))return [[{id,estado:'PENDIENTE_EVALUACION_LAB'}]];
  if(sql.includes('SELECT s.id,s.fecha_sesion'))return [assigned?[{id,fecha_sesion:new Date(Date.now()-1000)}]:[]];
  if(sql.startsWith('SELECT id FROM calidad.hojas_catacion_cva')){
   assert.equal(options.replacements.muestra,sample);assert.equal(options.replacements.catador,catador);
   return [[{id:'hoja-finalizada'}]];
  }
  throw Error('No debería escribir ni consultar otra hoja');
 }};
 return {service:new Service(null,db),calls};
}
test('una hoja enviada no puede repetirse aunque las otras muestras de la reunión sigan pendientes',async()=>{
 const {service,calls}=setup();
 await assert.rejects(service.registrarResultado(id,sample,{...payload(),catador_id:id},actor),error=>error.statusCode===409);
 assert.ok(calls.every(call=>!call.sql.startsWith('INSERT')&&!call.sql.startsWith('UPDATE')));
 assert.match(calls.find(call=>call.sql.startsWith('SELECT s.id')).sql,/FOR UPDATE/);
});
test('un catador ajeno al panel no puede sustituir la identidad ni el resultado de un asignado',async()=>{
 const {service,calls}=setup(false);
 await assert.rejects(service.registrarResultado(id,sample,{...payload(),catador_id:catador},actor),error=>error.statusCode===403);
 assert.ok(calls.every(call=>!call.sql.includes('SELECT id FROM calidad.hojas_catacion_cva')));
});
