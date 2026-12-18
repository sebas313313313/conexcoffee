import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import {reunionInput} from '../modules/sesiones_catacion/reunionInput.js';
import {createSesionCatacionRouter} from '../modules/sesiones_catacion/router/SesionCatacionRouter.js';
import requestInput from '../middleware/requestInput.js';
import errorHandler from '../middleware/errorHandler.js';
import Service from '../modules/sesiones_catacion/services/SesionCatacionService.js';
const id='11111111-1111-4111-8111-111111111111',muestra='22222222-2222-4222-8222-222222222222';
const payload={titulo:'Panel del laboratorio',fecha_sesion:new Date().toISOString(),muestras:[id,muestra],catador_ids:[id]};
test('una reunión admite n muestras distintas y un único panel, sin aceptar empresa o autor del cliente',()=>{
 const dto=reunionInput({...payload,laboratorio_id:muestra,empresa_creadora_id:muestra,creado_por:muestra});
 assert.equal(dto.muestras.length,2);assert.equal(dto.laboratorio_id,undefined);assert.equal(dto.creado_por,undefined);
 for(const data of [{...payload,muestras:[]},{...payload,muestras:[id,id]},{...payload,catador_ids:[id,id]},{...payload,muestras:['no-es-id']}])
  assert.throws(()=>reunionInput(data),error=>error.statusCode===422);
});
test('muestras y hojas inexistentes no se confunden con otra reunión; perfiles sin acceso se rechazan',async()=>{
 const service=new Service();
 await assert.rejects(service.perfil({id,rol_principal:'BROKER'}),error=>error.statusCode===403);
 await assert.rejects(service.detalleConPerfil('incorrecto',{role:'LABORATORIO'}),error=>error.statusCode===422);
 assert.match(service.alcance({role:'CATADOR'}),/a.catador_id=:catador/);
 assert.match(service.alcance({role:'EMPRESA_EXPORTADORA'}),/empresa_creadora_id=:empresa/);
});
test('HTTP exige sesión, laboratorio para crear y catador para enviar una hoja; ignora campos internos',async()=>{
 const calls=[];
 const fake={createForUser:async(dto,actor)=>{calls.push({dto,actor});return {id};},registrarResultado:async(...args)=>{calls.push(args);return {id:muestra};},
  getAllForUser:async()=>({data:[],meta:{}})};
 const auth=(req,res,next)=>{if(!req.headers.authorization)return res.sendStatus(401);req.user={id,rol_principal:req.headers.authorization};next();};
 const app=express();app.use(express.json(),requestInput);app.use('/api/sesiones-catacion',createSesionCatacionRouter(auth,fake));app.use(errorHandler);
 await request(app).get('/api/sesiones-catacion').expect(401);
 await request(app).post('/api/sesiones-catacion').set('Authorization','CATADOR').send(payload).expect(403);
 await request(app).post('/api/sesiones-catacion').set('Authorization','LABORATORIO').send({...payload,laboratorio_id:muestra,empresa_creadora_id:muestra}).expect(201);
 assert.equal(calls[0].dto.laboratorio_id,undefined);assert.equal(calls[0].actor.rol_principal,'LABORATORIO');
 const path=`/api/sesiones-catacion/${id}/muestras/${muestra}/resultado`;
 await request(app).post(path).set('Authorization','LABORATORIO').send({}).expect(403);
 await request(app).post(path).set('Authorization','CATADOR').send({puntuacion_catador:85,conclusion_catador:'',detalle_evaluacion:{},catador_id:muestra,muestra_sesion_id:id}).expect(200);
 assert.equal(calls[1][0],id);assert.equal(calls[1][1],muestra);assert.equal(calls[1][2].catador_id,undefined);assert.equal(calls[1][3].id,id);
 await request(app).post(`/api/sesiones-catacion/${id}/resultado`).set('Authorization','CATADOR').send({}).expect(res=>assert.ok([404,422].includes(res.status)));
 await request(app).put(`/api/sesiones-catacion/${id}`).set('Authorization','LABORATORIO').send({}).expect(res=>assert.ok([404,422].includes(res.status)));
});
