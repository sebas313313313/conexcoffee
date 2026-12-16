import test from 'node:test';
import assert from 'node:assert/strict';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';
import { sequelize } from '../config/database.js';

test('detalle de empresa devuelve productor y finca actuales sin mezclar colecciones del cliente',async t=>{
 const tx={};t.mock.method(sequelize,'transaction',async work=>work(tx));
 const record={id:'pre',productor:{id:'prod',correo_electronico:'cuenta@example.test',direccion:null},finca:{id:'farm',area_otros_cultivos_hectareas:0}};
 let authorized=false;
 t.mock.method(sequelize,'query',async(_sql,options)=>{assert.ok(authorized);assert.equal(options.transaction,tx);assert.equal(options.replacements.id,'pre');return [[record]];});
 const service=new Workflow();
 service.deEmpresa=async(id,actor,transaction)=>{assert.equal(id,'pre');assert.equal(actor.userId,'empresa');assert.equal(transaction,tx);authorized=true;};
 service.snapshots=async()=>[{estado_flujo:'Pendiente de asignar AT'}];
 const detail=await service.detalleEmpresa('pre',{userId:'empresa'});
 assert.equal(detail.productor.correo_electronico,'cuenta@example.test');assert.equal(detail.productor.direccion,null);
 assert.equal(detail.finca.area_otros_cultivos_hectareas,0);assert.equal(detail.flujo.estado_flujo,'Pendiente de asignar AT');
});
test('no lee datos del productor si la empresa no tiene acceso a la preoferta',async t=>{
 t.mock.method(sequelize,'transaction',async work=>work({}));
 let queried=false;t.mock.method(sequelize,'query',async()=>{queried=true;});
 const service=new Workflow();service.deEmpresa=async()=>{throw Object.assign(new Error('Sin acceso'),{statusCode:403});};
 await assert.rejects(service.detalleEmpresa('ajena',{}),error=>error.statusCode===403);
 assert.equal(queried,false);
});
