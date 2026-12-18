import BaseController from '../../baseController.js';
import FincaRepository from '../repository/FincaRepository.js';
import FincaService from '../services/FincaService.js';

class FincaController extends BaseController {
  constructor(service = new FincaService(new FincaRepository())) {
    super(service);
  }

  getAll = (req, res) =>
    this.execute(res, async () => {
      return await this.service.getAll(req.query, { userId: req.userId, userRole: req.userRole });
    });

  empresaVinculada = (req, res) => this.execute(res, () => this.service.empresaVinculada({ userId: req.userId, userRole: req.userRole }));

  certificate = async (req, res) => {
    try {
      const { nombre, bytes } = await this.service.certificate(req.params.id, { userId: req.userId, userRole: req.userRole });
      return res.set('Cache-Control', 'no-store').attachment(nombre).type('application/pdf').send(bytes);
    } catch (error) {
      return this.sendError(res, error);
    }
  };

  update = (req, res) => this.execute(res, () => this.service.update(req.params.id, req.body, { userId: req.userId, userRole: req.userRole }));

  create = (req, res) =>
    this.execute(res, async () => {
      return await this.service.create(req.body, { userId: req.userId, userRole: req.userRole });
    }, 201);

  getByCaficultor = (req, res) =>
    this.execute(res, async () => {
      const { caficultorId } = req.params;
      return await this.service.getFincasByCaficultor(caficultorId);
    });
}

export default FincaController;
