import {Router} from 'express';
import Controller from '../controller/SesionCatacionController.js';
import checkAuth from '../../../middleware/checkAuth.js';
import checkRoles from '../../../middleware/checkRoles.js';
import SesionCatacionService from '../services/SesionCatacionService.js';
export function createSesionCatacionRouter(auth=checkAuth,service=new SesionCatacionService()) {
const router=Router(),controller=new Controller(service);
router.use(auth);
router.get('/',controller.getAll);
router.get('/muestras-disponibles',checkRoles('LABORATORIO'),controller.disponibles);
router.get('/codigo/:codigo/qr',checkRoles('CATADOR'),controller.getQrPreview);
router.post('/codigo/:codigo/asignar-qr',checkRoles('CATADOR'),controller.assignFromQr);
router.get('/:id/qr',controller.getQrPayload);
router.get('/:id/detalles',controller.getById);
router.get('/:id',controller.getById);
router.post('/',checkRoles('LABORATORIO'),controller.create);
router.post('/:id/muestras/:muestraId/resultado',checkRoles('CATADOR'),controller.registrarResultado);
return router;
}
export default createSesionCatacionRouter();
