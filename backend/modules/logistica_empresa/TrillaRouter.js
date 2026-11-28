import { Router } from 'express';
import checkAuth from '../../middleware/checkAuth.js';
import checkRoles from '../../middleware/checkRoles.js';
import BaseController from '../baseController.js';
import LogisticaService from './LogisticaService.js';

const router=Router(),service=new LogisticaService(),controller=new BaseController();
const actor=(req)=>({userId:req.userId,userRole:req.userRole});
router.use(checkAuth);
router.get('/',checkRoles('EMPRESA_EXPORTADORA','LABORATORIO'),(req,res)=>controller.execute(res,()=>service.trillas(actor(req))));
router.put('/preoferta/:preofertaId/recepcion',checkRoles('EMPRESA_EXPORTADORA'),(req,res)=>controller.execute(res,()=>service.recibir(req.params.preofertaId,req.body,actor(req))));
router.put('/preoferta/:preofertaId/preparacion',checkRoles('EMPRESA_EXPORTADORA'),(req,res)=>controller.execute(res,()=>service.preparar(req.params.preofertaId,req.body,actor(req),req.body.consolidar===true)));
router.post('/:id/evaluacion',checkRoles('LABORATORIO'),(req,res)=>controller.execute(res,()=>service.evaluar(req.params.id,req.body,actor(req)),201));
export default router;
