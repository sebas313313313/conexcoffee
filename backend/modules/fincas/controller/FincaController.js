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
