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
  create = (req, res) => this.execute(res, () => this.service.create(req.body,
    { userId: req.userId, userRole: req.userRole }), 201);
  update = (req, res) => this.execute(res, () => this.service.update(req.params.id, req.body,
    { userId: req.userId, userRole: req.userRole }));
  landingPrice = (req, res) => this.execute(res.set('Cache-Control', 'no-store'), () => this.service.landingPrice(req.userId));
  analysisFiles = (req, res) => this.execute(res.set('Cache-Control', 'no-store'), () => this.service.analysisFiles(req.params.id, req.userId));
  analysisFile = async (req, res) => {
    try {
      const file = await this.service.analysisFile(req.params.id, req.userId, req.params.tipo);
      return res.set('Cache-Control', 'no-store').attachment(file.nombre).type(file.contenido_tipo).send(file.contenido);
    } catch (error) {
      return this.sendError(res, error);
    }
  };
  trmVigente = (_req, res) => this.execute(res, () => trmService.current());
  detalleEmpresa = (req, res) => this.execute(res.set('Cache-Control', 'no-store'), () => this.workflow.detalleEmpresa(req.params.id,
    { userId: req.userId, userRole: req.userRole }));
  documentoEmpresa = async (req, res) => {
    try {
      const file = await this.workflow.documentoEmpresa(req.params.id, req.params.tipo, { userId: req.userId, userRole: req.userRole });
      return res.set('Cache-Control', 'no-store').attachment(file.nombre).type(file.contenido_tipo).send(file.contenido);
    } catch (error) {
      return this.sendError(res, error);
    }
  };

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
