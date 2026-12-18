import BaseController from '../../baseController.js';
import SesionCatacionService from '../services/SesionCatacionService.js';
export default class SesionCatacionController extends BaseController {
 constructor(service=new SesionCatacionService()){super(service);}
 create=(req,res)=>this.execute(res,()=>this.service.createForUser(req.body,req.user),201);
 getAll=(req,res)=>this.execute(res,()=>this.service.getAllForUser(req.query,req.user));
 getById=(req,res)=>this.execute(res,()=>this.service.getById(req.params.id,req.user));
 disponibles=(req,res)=>this.execute(res,()=>this.service.disponibles(req.user));
 getQrPreview=(req,res)=>this.execute(res,()=>this.service.getQrPreview(req.params.codigo,req.user));
 assignFromQr=(req,res)=>this.execute(res,()=>this.service.assignFromQr(req.params.codigo,req.user));
 getQrPayload=(req,res)=>this.execute(res,()=>this.service.createQrPayload(req.params.id,req.user));
 registrarResultado=(req,res)=>this.execute(res,()=>this.service.registrarResultado(req.params.id,req.params.muestraId,req.body,req.user));
}
