import test from 'node:test';
import assert from 'node:assert/strict';
import Service from '../modules/preofertas/services/PreofertaService.js';

test('una preoferta no nace publicada ni en una fase avanzada por un estado enviado desde el cliente',async()=>{
  let created=false;
  const service=new Service({create:async()=>{created=true;}});
  for(const estado of ['OFERTA_PUBLICADA','Publicada','Aceptada','Aprobada','CONTRATADA','PENDIENTE_EVALUACION_LAB','EN_INSPECCION_CAMPO']) {
    await assert.rejects(service.create({estado}),error=>error.statusCode===422);
  }
  assert.equal(created,false);
});
test('una creación válida conserva el estado inicial sin agregar asignaciones ni decisiones',async()=>{
  const service=new Service({count:async()=>0,create:async data=>data});
  service.resolveIds=async()=>({});
  const result=await service.create({estado:'Pendiente',asistente_tecnico_id:'at',laboratorio_asignado_id:'lab',fecha_decision:'2026-12-11'});
  assert.equal(result.estado,'OFERTA_DIRECTA_ASIGNADA');
  assert.equal(result.asistente_tecnico_id,undefined);assert.equal(result.laboratorio_asignado_id,undefined);
  assert.equal(result.fecha_decision,undefined);
});
test('ni PUT ni el cambio directo de estado permiten publicar aunque aún no tenga AT o laboratorio',async()=>{
  let updated=false;
  const current={estado:'OFERTA_DIRECTA_ASIGNADA',asistente_tecnico_id:null,laboratorio_asignado_id:null,update:async()=>{updated=true;}};
  const service=new Service({findById:async()=>current,update:async()=>{updated=true;}});
  for(const estado of ['OFERTA_PUBLICADA','Publicada','Aceptada','CONTRATADA']){
    await assert.rejects(service.update('pre',{estado}),error=>error.statusCode===422);
    await assert.rejects(service.cambiarEstado('pre',estado),error=>error.statusCode===422);
  }
  assert.equal(updated,false);
});
