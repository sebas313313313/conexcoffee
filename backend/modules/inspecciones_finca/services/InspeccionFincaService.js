import BaseService from '../../baseService.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import { sequelize } from '../../../config/database.js';
import webPushService from '../../../services/WebPushService.js';
import { validateInspectionConditions } from '../condiciones.js';
import muestrasService from '../../inventario_precintos_qr/services/MuestrasPrecintoService.js';

class InspeccionFincaService extends BaseService {
  /**
   * @param {import('../repository/InspeccionFincaRepository.js').default} repository
   */
  constructor(repository) {
    super(repository, 'Inspección Técnica en Finca');
  }
  async createForActor(data, actor) {
    if (!actor?.id) throw new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code,'Se requiere una sesión para registrar las muestras',null,403);
    return this.create(data, { muestrasActor: actor });
  }

  async create(data, options = {}) {
    const payload=validateInspectionConditions(data);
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

    const save=async transaction=>{
      let prepared;
      if (options.muestrasActor) {
        prepared = await muestrasService.preparar(options.muestrasActor, data, transaction);
        payload.asistente_tecnico_id = prepared.context.tecnico_id;
        payload.codigo_precinto_muestra_lab = prepared.laboratorio.codigo_suncho_precinto;
        payload.codigo_precinto_muestra_comercial = prepared.comercial.codigo_suncho_precinto;
        payload.muestra_lab_extraida_gramos = 1000;
        payload.muestra_comercial_sellada_kg = 5;
      }
      const result=await super.create(payload,{...options,transaction});
      if (prepared) await muestrasService.vincular(prepared, result, transaction);
      if(result.preoferta_id)await webPushService.enqueue('INSPECCION',result.preoferta_id,{transaction,eventKey:`inspeccion:${result.id}`});
      return result;
    };
    return options.transaction?save(options.transaction):sequelize.transaction(save);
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

  async update(id,data,options={}){
    const current=await this.getById(id);
    if (current.codigo_precinto_muestra_lab && ['preoferta_id','asistente_tecnico_id',
      'codigo_precinto_muestra_comercial','muestra_lab_extraida_gramos','muestra_comercial_sellada_kg']
      .some(key => Object.hasOwn(data,key) && String(data[key]) !== String(current[key]))) {
      throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,'Las muestras de una inspección registrada no se pueden reemplazar',null,422);
    }
    const payload=validateInspectionConditions({...(current.toJSON ? current.toJSON() : current),...data});
    delete payload.id;
    return super.update(id,payload,options);
  }

  async getByPreoferta(preofertaId) {
    return await this.repository.findByPreofertaId(preofertaId);
  }
}

export default InspeccionFincaService;
