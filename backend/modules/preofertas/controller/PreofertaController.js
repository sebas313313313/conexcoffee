import BaseController from '../../baseController.js';
import PreofertaRepository from '../repository/PreofertaRepository.js';
import PreofertaService from '../services/PreofertaService.js';
import PreofertaWorkflowService from '../services/PreofertaWorkflowService.js';
import trmService from '../../../services/TrmService.js';

class PreofertaController extends BaseController {
  constructor(service = new PreofertaService(new PreofertaRepository())) {
    super(service);
    this.workflow = new PreofertaWorkflowService();
  }

  getAll = (req, res) =>
    this.execute(res, async () => {
      return await this.service.getAll(req.query, { userId: req.userId, userRole: req.userRole });
    });
  trmVigente = (_req, res) => this.execute(res, () => trmService.current());
  detalleEmpresa = (req,res)=>this.execute(res,()=>this.workflow.detalleEmpresa(req.params.id,{userId:req.userId,userRole:req.userRole}));

  cambiarEstado = (req, res) =>
    this.execute(res, async () => {
      const { id } = req.params;
      const { estado } = req.body;
      return await this.service.cambiarEstado(id, estado);
    });

  asignarTecnico = (req, res) => this.execute(res, () =>
    this.service.asignarTecnico(req.params.id, req.body.asistente_tecnico_id,
      { userId: req.userId, userRole: req.userRole }));

  asignarLaboratorio = (req, res) => this.execute(res, () => this.workflow.asignarLaboratorio(
    req.params.id, req.body.laboratorio_id, { userId: req.userId, userRole: req.userRole }));
  registrarAnalisis = (req, res) => this.execute(res, () => this.workflow.registrarAnalisis(
    req.params.id, req.body, { userId: req.userId, userRole: req.userRole }), 201);
  asignarCatadores = (req, res) => this.execute(res, () => this.workflow.asignarCatadores(
    req.params.id, req.body.catador_ids, { userId: req.userId, userRole: req.userRole }, req.body.evaluacion_fisica_id));
  decidir = (req, res) => this.execute(res, () => this.workflow.decidir(
    req.params.id, req.body, { userId: req.userId, userRole: req.userRole }));
  resultadosEmpresa = (req, res) => this.execute(res, () => this.workflow.resultadosEmpresa(
    req.params.id, { userId: req.userId, userRole: req.userRole }));
}

export default PreofertaController;
