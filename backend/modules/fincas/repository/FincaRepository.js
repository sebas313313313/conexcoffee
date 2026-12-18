import BaseRepository from '../../baseRepository.js';
import Finca from '../Finca.js';

class FincaRepository extends BaseRepository {
  constructor() {
    super(Finca);
  }

  async findByCaficultorId(caficultorId) {
    return await this.model.findAll({
      where: { caficultor_id: caficultorId }
    });
  }

  findCertificate(id, caficultorId, options = {}) {
    return this.model.unscoped().findOne({
      ...options,
      where: { id, caficultor_id: caficultorId },
      attributes: ['certificacion_pdf_nombre', 'certificacion_pdf_bytes'],
      logging: false,
    });
  }
}

export default FincaRepository;
