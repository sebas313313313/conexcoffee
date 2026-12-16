import { Router } from 'express';
import PreofertaController from '../controller/PreofertaController.js';
import checkAuth from '../../../middleware/checkAuth.js';
import checkRoles from '../../../middleware/checkRoles.js';

const router = Router();
const controller = new PreofertaController();

// Rutas de consulta
router.get('/', checkAuth, controller.getAll);
router.get('/precio-publicacion', checkAuth, checkRoles('CAFICULTOR'), controller.landingPrice);
router.get('/:id/analisis-adjuntos', checkAuth, checkRoles('CAFICULTOR'), controller.analysisFiles);
router.get('/:id/analisis-adjuntos/:tipo', checkAuth, checkRoles('CAFICULTOR'), controller.analysisFile);
router.get('/trm-vigente', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.trmVigente);
router.get('/:id/resultados-laboratorio', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.resultadosEmpresa);
router.get('/:id/detalle-empresa', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.detalleEmpresa);
router.get('/:id/documentos-empresa/:tipo', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.documentoEmpresa);
router.get('/:id', controller.getById);

// Gestión de preofertas
router.post('/', checkAuth, checkRoles('ADMINISTRADOR','EMPRESA_EXPORTADORA','CAFICULTOR'), controller.create);
router.put('/:id', checkAuth, checkRoles('ADMINISTRADOR','EMPRESA_EXPORTADORA','CAFICULTOR'), controller.update);
router.patch('/:id/asignar-tecnico', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.asignarTecnico);
router.patch('/:id/asignar-laboratorio', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.asignarLaboratorio);
router.post('/:id/analisis-fisico', checkAuth, checkRoles('LABORATORIO'), controller.registrarAnalisis);
router.post('/:id/asignar-catadores', checkAuth, checkRoles('LABORATORIO'), controller.asignarCatadores);
router.post('/:id/decision', checkAuth, checkRoles('EMPRESA_EXPORTADORA'), controller.decidir);
router.patch('/:id/estado', checkAuth, checkRoles('ADMINISTRADOR', 'EMPRESA_EXPORTADORA', 'ASISTENTE_TECNICO'), controller.cambiarEstado);
router.delete('/:id', checkAuth, checkRoles('ADMINISTRADOR','EMPRESA_EXPORTADORA','CAFICULTOR'), controller.delete);

export default router;
