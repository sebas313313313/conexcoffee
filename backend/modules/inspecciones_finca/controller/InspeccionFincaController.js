import BaseController from '../../baseController.js';
import InspeccionFincaRepository from '../repository/InspeccionFincaRepository.js';
import InspeccionFincaService from '../services/InspeccionFincaService.js';

class InspeccionFincaController extends BaseController {
  constructor(service = new InspeccionFincaService(new InspeccionFincaRepository())) {
    super(service);
  }
  create = (req, res) => this.execute(res, () => this.service.createForActor(req.body, req.user), 201);

  getByPreoferta = (req, res) =>
    this.execute(res, async () => {
      const { preofertaId } = req.params;
      return await this.service.getByPreoferta(preofertaId);
    });

  getAll = (req, res) => this.execute(res, () =>
    this.service.getAll(req.query, { userId: req.userId, userRole: req.userRole }));
}

export default InspeccionFincaController;
