import { Router } from 'express';
import checkAuth from '../../middleware/checkAuth.js';
import BaseController from '../baseController.js';
import BrokerPanelService from './BrokerPanelService.js';
import BrokerMuestrasService from './BrokerMuestrasService.js';
import BrokerPedidosService from './BrokerPedidosService.js';
import BrokerEventosService from './BrokerEventosService.js';

export function createBrokerPanelRouter(auth = checkAuth, service = new BrokerPanelService(), muestras = new BrokerMuestrasService(), pedidos = new BrokerPedidosService(), eventos = new BrokerEventosService()) {
  const router = Router(), controller = new BaseController();
  router.use(auth);
  router.get('/eventos', (req,res) => controller.execute(res, () => eventos.listar(req.user)));
  router.post('/eventos', (req,res) => controller.execute(res, () => eventos.crear(req.body,req.user),201));
  router.get('/eventos/:id', (req,res) => {
    const {id}=req.params;
    return controller.execute(res, () => eventos.detalle(id,req.user));
  });
  router.post('/eventos/:id/asistentes', (req,res) => {
    const {id}=req.params;
    return controller.execute(res, () => eventos.registrar(id,req.body,req.user),201);
  });
  router.patch('/eventos/:id/asistentes/:asistenteId', (req,res) => {
    const {id,asistenteId}=req.params;
    return controller.execute(res, () => eventos.asistencia(id,asistenteId,req.body,req.user));
  });
  router.patch('/eventos/:id/cierre', (req,res) => {
    const {id}=req.params;
    return controller.execute(res, () => eventos.cerrar(id,req.body,req.user));
  });
  router.post('/pedidos/:id/envio', (req,res) => {
    const {id}=req.params;
    return controller.execute(res, () => pedidos.movimiento(id,req.body,req.user),201);
  });
  router.post('/pedidos/:id/entrega', (req,res) => {
    const {id}=req.params;
    return controller.execute(res, () => pedidos.movimiento(id,req.body,req.user,true));
  });
  router.get('/muestras', (req,res) => controller.execute(res, () => muestras.banco(req.user)));
  router.get('/muestras/envios', (req,res) => controller.execute(res, () => muestras.envios(req.user)));
  router.post('/muestras/recepciones', (req,res) => controller.execute(res, () => muestras.recibir(req.body,req.user),201));
  router.post('/muestras/envios', (req,res) => controller.execute(res, () => muestras.enviar(req.body,req.user),201));
  router.post('/muestras/envios/:id/entrega', (req,res) => {
    const { id }=req.params;
    return controller.execute(res, () => muestras.entregar(id,req.body,req.user));
  });
  router.get('/ofertas/:id', (req,res) => {
    const { id } = req.params;
    return controller.execute(res, () => service.detalleOferta(id,req.user));
  });
  for (const resource of ['preofertas','ofertas','pedidos','compradores']) {
    router.get(`/${resource}`, (req,res) => controller.execute(res, () => service[resource](req.user)));
  }
  router.get('/contenedores', (req,res) => {
    const { page, limit } = req.query;
    return controller.execute(res, () => service.contenedores(req.user, { page, limit }));
  });
  return router;
}
export default createBrokerPanelRouter();
