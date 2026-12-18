import {errorReunion} from '../../sesiones_catacion/reunionInput.js';
import {Router} from 'express';
import checkAuth from '../../../middleware/checkAuth.js';
import BaseController from '../../baseController.js';
import SesionCatacionService from '../../sesiones_catacion/services/SesionCatacionService.js';
const router=Router(),controller=new BaseController(),service=new SesionCatacionService();
router.use(checkAuth);
router.get('/',(req,res)=>controller.execute(res,()=>service.getHojas(req.query,req.user)));
router.get('/sesion/:sesionId',(req,res)=>controller.execute(res,()=>service.getHojas({sesion_id:req.params.sesionId},req.user)));
router.get('/:id',(req,res)=>controller.execute(res,async()=>{
 const {data}=await service.getHojas({id:req.params.id},req.user);
 if(!data.length)throw errorReunion('Hoja no disponible',404);
 return data[0];
}));
export default router;
