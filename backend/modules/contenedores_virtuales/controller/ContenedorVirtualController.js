import BaseController from '../../baseController.js';
import ContenedorService from '../../logistica_empresa/ContenedorService.js';

const actor = (req) => req.userId ? { userId:req.userId,userRole:req.userRole } : null;

class ContenedorVirtualController extends BaseController {
  constructor(service = new ContenedorService()) {
    super(service);
  }

  autorizarZarpe = (req, res) =>
    this.execute(res, async () => {
      const { id } = req.params;
      const { numero_bl_maritimo } = req.body;
      return await this.service.authorizeSailing(id, numero_bl_maritimo, actor(req));
    });

  getDisponibles = (req, res) =>
    this.execute(res, async () => {
      return await this.service.list({ ...req.query,disponibles:true },actor(req));
    });
  getAll = (req,res) => this.execute(res,()=>this.service.list(req.query,actor(req)));
  getById = (req,res) => this.execute(res,()=>this.service.detail(req.params.id,actor(req)));
  create = (req,res) => this.execute(res,()=>this.service.create(req.body,actor(req)),201);
  update = (req,res) => this.execute(res,()=>this.service.update(req.params.id,req.body,actor(req)));
  delete = (req,res) => this.execute(res,()=>this.service.destroy(req.params.id,actor(req)));
  assign = (req,res) => this.execute(res,()=>this.service.assign(req.params.id,req.body.pedido_ids,actor(req)));
  remove = (req,res) => this.execute(res,()=>this.service.remove(req.params.id,req.params.preofertaId,actor(req)));
  state = (req,res) => this.execute(res,()=>this.service.changeState(req.params.id,req.body.estado,actor(req)));
}

export default ContenedorVirtualController;
