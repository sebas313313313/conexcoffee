import { Router } from 'express';
import InventarioPrecintoQrController from '../controller/InventarioPrecintoQrController.js';
import checkAuth from '../../../middleware/checkAuth.js';
import checkRoles from '../../../middleware/checkRoles.js';
import BrokerMuestrasService from '../../brokers/BrokerMuestrasService.js';
import muestrasService from '../services/MuestrasPrecintoService.js';

const router = Router();
const controller = new InventarioPrecintoQrController();
const muestrasBroker = new BrokerMuestrasService();
router.post('/:id/despacho-broker',checkAuth,checkRoles('EMPRESA_EXPORTADORA'),(req,res)=>{
  const {id}=req.params;
  return controller.execute(res,()=>muestrasBroker.despacharOrigen(id,req.body,req.user),201);
});
router.post('/validar-muestra', checkAuth, checkRoles('ASISTENTE_TECNICO','EMPRESA_EXPORTADORA','ADMINISTRADOR'), (req, res) => {
  const { codigo, preoferta_id } = req.body;
  return controller.execute(res, () => muestrasService.validar(req.user, { codigo, preoferta_id }));
});

router.get('/', checkAuth, (req, res) =>
  controller.execute(res, () => controller.service.listar(req.user, req.query)));
router.post('/lotes', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), (req, res) =>
  controller.execute(res, () => controller.service.crearLote(req.user, req.body), 201));
router.post('/entregas', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), (req, res) =>
  controller.execute(res, () => controller.service.entregarLote(req.user, req.body)));
router.post('/vincular-saco', checkAuth, checkRoles('ASISTENTE_TECNICO'), (req, res) =>
  controller.execute(res, () => controller.service.vincularSaco(req.user, req.body), 201));
router.patch('/vinculos/:token', checkAuth, checkRoles('ASISTENTE_TECNICO'), (req, res) =>
  controller.execute(res, () => controller.service.corregirVinculo(req.user, req.params.token, req.body)));
router.patch('/:id/anular', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), (req, res) =>
  controller.execute(res, () => controller.service.anular(req.user, req.params.id, req.body?.motivo)));
router.delete('/:id', checkAuth, checkRoles('ADMINISTRADOR'), controller.delete);

export default router;
