import BaseService from '../../baseService.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import { sequelize } from '../../../config/database.js';

class InspeccionFincaService extends BaseService {
  /**
   * @param {import('../repository/InspeccionFincaRepository.js').default} repository
   */
  constructor(repository) {
    super(repository, 'Inspección Técnica en Finca');
  }

  async create(data, options = {}) {
    const humedad = parseFloat(data.humedad_pergamino_porcentaje);

    // Validación técnica bloqueante: El pergamino debe tener entre 10.0% y 11.0%
    // para evitar exceder el límite exportable del 12.5% al trillar a verde.
    if (isNaN(humedad) || humedad < 10.0 || humedad > 11.0) {
      throw new DomainError(
        ERROR_CATALOG.HUMIDITY_OUT_OF_RANGE.code,
        ERROR_CATALOG.HUMIDITY_OUT_OF_RANGE.message,
        `Humedad registrada: ${isNaN(humedad) ? 'No especificada' : humedad + '%'}. El rango óptimo exigido para café especial en pergamino seco es de 10.0% a 11.0% (límite crítico trilla verde: 12.5%). Se requiere reacondicionamiento y secado en finca antes de autorizar el precintado.`,
        422
      );
    }

    return await super.create(data, options);
  }

  async getAll(query = {}, actor = null) {
    if (actor?.userRole !== 'ASISTENTE_TECNICO') return super.getAll(query);
    const [rows] = await sequelize.query(
      'SELECT id FROM personas.asistentes_tecnicos WHERE usuario_id = :uid AND activo = true LIMIT 1',
      { replacements: { uid: actor.userId } }
    );
    if (!rows[0]) return { data: [], meta: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
    return super.getAll({ ...query, asistente_tecnico_id: rows[0].id });
  }

  async getByPreoferta(preofertaId) {
    return await this.repository.findByPreofertaId(preofertaId);
  }
}

export default InspeccionFincaService;
