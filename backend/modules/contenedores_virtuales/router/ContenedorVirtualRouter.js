import { Router } from 'express';
import ContenedorVirtualController from '../controller/ContenedorVirtualController.js';
import checkAuth from '../../../middleware/checkAuth.js';
import checkRoles from '../../../middleware/checkRoles.js';
import { sensitiveLimiter } from '../../../middleware/rateLimiter.js';

const router = Router();
const controller = new ContenedorVirtualController();
const optionalAuth = (req,res,next) => (req.headers.authorization || /(?:^|;\s*)(?:token|jwt)=/.test(req.headers.cookie || ''))
  ? checkAuth(req,res,next) : next();

// Rutas públicas y de consulta
router.get('/', optionalAuth, controller.getAll);
router.get('/disponibles', optionalAuth, controller.getDisponibles);
router.get('/:id', optionalAuth, controller.getById);

// Gestión logística
router.post('/', checkAuth, checkRoles('ADMINISTRADOR', 'EMPRESA_EXPORTADORA'), controller.create);
router.put('/:id', checkAuth, checkRoles('ADMINISTRADOR', 'EMPRESA_EXPORTADORA'), controller.update);
router.post('/:id/ofertas', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.assign);
router.delete('/:id/ofertas/:preofertaId', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.remove);
router.patch('/:id/estado', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.state);

// Operación crítica: Autorizar zarpe marítimo (Protegido con sensitiveLimiter y roles de exportación)
router.post('/:id/autorizar-zarpe', sensitiveLimiter, checkAuth, checkRoles('ADMINISTRADOR', 'EMPRESA_EXPORTADORA'), controller.autorizarZarpe);

router.delete('/:id', checkAuth, checkRoles('ADMINISTRADOR','EMPRESA_EXPORTADORA'), controller.delete);

export default router;
