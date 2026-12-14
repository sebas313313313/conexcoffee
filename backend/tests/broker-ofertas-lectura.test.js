import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import BrokerPanelService from '../modules/brokers/BrokerPanelService.js';
import { createBrokerPanelRouter } from '../modules/brokers/BrokerPanelRouter.js';
import UsuarioRepository from '../modules/usuarios_sistema/repository/UsuarioSistemaRepository.js';
import PreofertaRouter from '../modules/preofertas/router/PreofertaRouter.js';
import PedidoRouter from '../modules/pedidos_internacionales/router/PedidoInternacionalRouter.js';
import OfertaPublicaRouter from '../modules/preofertas/router/OfertasPublicasRouter.js';
import errorHandler from '../middleware/errorHandler.js';
import { sequelize } from '../config/database.js';

const id='11111111-1111-4111-8111-111111111111';
const actor={id,rol_principal:'BROKER',esta_activo:true};
const transaction={};
function fixture(visible) {
  const detail={id,productor:{nombres:'Productor real'},finca:{imagenes:['/api/imagenes/fincas-photo.webp']},
    flujo:{resultado_catacion:84,puede_decidir:true,puede_asignar_tecnico:true}};
  const lab={analisis_fisico:{humedad_porcentaje:10.5},catadores:[{puntaje_sca:84}],puede_decidir:true};
  const db={transaction:async work=>work(transaction),query:async(sql,options)=>{
    assert.equal(options.transaction,transaction);
    if(sql.includes('FROM personas.brokers'))return [[{id,empresa_id:id}]];
    assert.equal(options.replacements.id,id);
    assert.match(sql,/p\.estado='OFERTA_LIBRE'/);
    assert.match(sql,/p\.fecha_expiracion_oferta_libre>now\(\)/);
    assert.match(sql,/COALESCE\(p\.empresa_aliada_asignada_id,c\.empresa_exportadora_id\)=:empresa/);
    assert.match(sql,/FOR SHARE OF p,c/);
    return [visible?[{id,estado:'OFERTA_LIBRE',alcance:'LIBRE'}]:[]];
  }};
  const workflow={detalleConsulta:async(key,tx)=>{assert.equal(key,id);assert.equal(tx,transaction);return detail;},
    resultadosConsulta:async(pre,tx)=>{assert.equal(pre.id,id);assert.equal(tx,transaction);return lab;}};
  return {service:new BrokerPanelService(db,workflow,{listar:async()=>assert.fail('Una preoferta libre no es una publicación de venta')}),detail,lab};
}
test('la ficha libre conserva origen, fotos e informes reales y no concede acciones de empresa', async () => {
  const {service,detail,lab}=fixture(true);
  const result=await service.detalleOferta(id,actor);
  assert.equal(result.solo_lectura,true);assert.equal(result.alcance,'LIBRE');assert.equal(result.publicacion,null);
  assert.deepEqual(result.finca,detail.finca);assert.deepEqual(result.productor,detail.productor);
  assert.deepEqual(result.laboratorio.analisis_fisico,lab.analisis_fisico);
  assert.deepEqual(result.laboratorio.catadores,lab.catadores);
  assert.equal(result.flujo.puede_decidir,undefined);assert.equal(result.laboratorio.puede_decidir,undefined);
});
test('la ficha rechaza registros privados ajenos o libres vencidos antes de consultar datos personales', async () => {
  const {service}=fixture(false);
  service.workflow.detalleConsulta=async()=>assert.fail('No consultar datos privados');
  await assert.rejects(service.detalleOferta(id,actor),error=>error.statusCode===404);
  await assert.rejects(service.detalleOferta('id-invalido',actor),error=>error.statusCode===422);
});
test('la ruta de ficha permite GET y no registra interés, compra ni reserva', async () => {
  const {service}=fixture(true);
  const app=express();app.use('/api/broker-panel',createBrokerPanelRouter((req,_res,next)=>{req.user=actor;next();},service));
  await request(app).get('/api/broker-panel/ofertas/'+id).expect(200);
  for(const method of ['post','put','patch','delete'])await request(app)[method]('/api/broker-panel/ofertas/'+id).expect(404);
});
test('el broker tampoco puede editar preofertas o comprar por rutas antiguas', async t => {
  t.mock.method(UsuarioRepository.prototype,'findById',async()=>actor);
  t.mock.method(sequelize,'query',async()=>[[]]); // Contexto de auditoría de autenticación, sin base de datos.
  const token=jwt.sign({id},process.env.JWT_SECRET || 'conexcoffee_secret_key',{expiresIn:'1m'});
  const app=express();app.use(express.json());
  app.use('/api/preofertas',PreofertaRouter);app.use('/api/pedidos',PedidoRouter);
  app.use('/api/ofertas-publicas',OfertaPublicaRouter);app.use(errorHandler);
  for(const [method,path] of [['post','/api/preofertas'],['put','/api/preofertas/'+id],['delete','/api/preofertas/'+id],
    ['post','/api/pedidos'],['post','/api/ofertas-publicas/'+id+'/comprar']]) {
    await request(app)[method](path).set('Authorization','Bearer '+token).send({}).expect(403);
  }
});
