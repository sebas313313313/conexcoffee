import BaseController from '../../baseController.js';
import EvaluacionFisicaRepository from '../repository/EvaluacionFisicaRepository.js';
import EvaluacionFisicaService from '../services/EvaluacionFisicaService.js';

class EvaluacionFisicaController extends BaseController {
  constructor(service = new EvaluacionFisicaService(new EvaluacionFisicaRepository())) {
    super(service);
  }

  getByPreoferta = (req, res) =>
    this.execute(res, async () => {
      const { preofertaId } = req.params;
      return await this.service.getByPreoferta(preofertaId);
    });

  getAll = (req, res) => this.execute(res, () => this.service.getAll(req.query,
    { userId: req.userId, userRole: req.userRole }));
  update = (req,res)=>this.execute(res,()=>this.service.updateForActor(req.params.id,req.body,
    {userId:req.userId,userRole:req.userRole}));
}

export default EvaluacionFisicaController;
