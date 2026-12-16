import BaseService from '../../baseService.js';
import { pickInput } from '../../../middleware/requestInput.js';
import { physicalFields } from '../../../middleware/requestContracts.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import { sequelize } from '../../../config/database.js';
import { physicalDetails } from '../physicalDetails.js';

const IS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class EvaluacionFisicaService extends BaseService {
  /**
   * @param {import('../repository/EvaluacionFisicaRepository.js').default} repository
   */
  constructor(repository) {
    super(repository, 'Evaluación Física de Laboratorio');
  }

  async resolveReferences(data = {}) {
    let laboratorio_id =
      data.laboratorio_id && IS_UUID.test(String(data.laboratorio_id)) ? data.laboratorio_id : null;
    if (!laboratorio_id && data.laboratorio) {
      const [lRows] = await sequelize.query(
        `SELECT id FROM personas.laboratorios WHERE nombre_laboratorio ILIKE :q LIMIT 1`,
        { replacements: { q: `%${data.laboratorio}%` } }
      );
      if (lRows?.[0]?.id) laboratorio_id = lRows[0].id;
    }
    if (!laboratorio_id) {
      const [lRows] = await sequelize.query(`SELECT id FROM personas.laboratorios LIMIT 1`);
      laboratorio_id = lRows?.[0]?.id || null;
    }

    let preoferta_id =
      data.preoferta_id && IS_UUID.test(String(data.preoferta_id)) ? data.preoferta_id : null;
    const preCode = data.codigoPreoferta || data.lote_origen || data.codigoLote;
    if (!preoferta_id && preCode) {
      const [pRows] = await sequelize.query(
        `SELECT id FROM cosechas.preofertas WHERE codigo_preoferta ILIKE :q LIMIT 1`,
        { replacements: { q: `%${preCode}%` } }
      );
      if (pRows?.[0]?.id) preoferta_id = pRows[0].id;
    }
    if (!preoferta_id) {
      const [pRows] = await sequelize.query(`SELECT id FROM cosechas.preofertas LIMIT 1`);
      preoferta_id = pRows?.[0]?.id || null;
    }

    return { laboratorio_id, preoferta_id };
  }

  normalize(data = {}, isCreate = false) {
    const parseNum = (val, fallback) => {
      if (val === undefined || val === null || val === '') return fallback;
      const cleaned = parseFloat(String(val).replace(/[^0-9.]/g, ''));
      return isNaN(cleaned) ? fallback : cleaned;
    };

    const codigo_analisis =
      data.codigo_analisis || data.codigo || (isCreate ? `ANALISIS-FIS-${Date.now()}` : undefined);
    const etapa = data.etapa || (isCreate ? 'FASE_1_FINCA_MUESTRA' : undefined);
    const analista_nombre =
      data.analista_nombre ||
      data.responsable ||
      data.catadorAsignado ||
      data.laboratorio ||
      (isCreate ? 'Analista de Laboratorio' : undefined);
    const fecha_analisis = data.fecha_analisis || data.fecha || data.fechaRegistro || (isCreate ? new Date() : undefined);
    const peso_muestra_analizada_gramos = parseNum(
      data.peso_muestra_analizada_gramos ?? data.peso ?? data.peso_g ?? data.pesoMuestra,
      isCreate ? 350 : undefined
    );
    const humedad_porcentaje = parseNum(
      data.humedad_porcentaje ?? data.humedad,
      isCreate ? 11.0 : undefined
    );
    const densidad_g_l = parseNum(data.densidad_g_l ?? data.densidad, isCreate ? 705 : undefined);
    const actividad_agua_aw = parseNum(data.actividad_agua_aw ?? data.aw, isCreate ? 0.62 : undefined);
    const factor_rendimiento = parseNum(
      data.factor_rendimiento ?? data.factorRendimiento,
      isCreate ? 89.0 : undefined
    );
    const defectos_primer_grupo =
      data.defectos_primer_grupo ?? data.defectosPrimerGrupo ?? (isCreate ? 0 : undefined);
    const defectos_segundo_grupo =
      data.defectos_segundo_grupo ?? data.defectosSegundoGrupo ?? (isCreate ? 2 : undefined);
    const es_conforme =
      data.es_conforme !== undefined
        ? Boolean(data.es_conforme)
        : data.estado === 'Aprobada' || data.estado === 'Completado' || isCreate
          ? true
          : undefined;

    const payload = { ...pickInput(data, physicalFields), ...physicalDetails(data) };
    delete payload.detalleAnalisisFisico;
    if (codigo_analisis) payload.codigo_analisis = codigo_analisis;
    if (etapa) payload.etapa = etapa;
    if (analista_nombre) payload.analista_nombre = analista_nombre;
    if (fecha_analisis) payload.fecha_analisis = fecha_analisis;
    if (peso_muestra_analizada_gramos !== undefined) {
      payload.peso_muestra_analizada_gramos = peso_muestra_analizada_gramos;
    }
    if (humedad_porcentaje !== undefined) payload.humedad_porcentaje = humedad_porcentaje;
    if (densidad_g_l !== undefined) payload.densidad_g_l = densidad_g_l;
    if (actividad_agua_aw !== undefined) payload.actividad_agua_aw = actividad_agua_aw;
    if (factor_rendimiento !== undefined) payload.factor_rendimiento = factor_rendimiento;
    if (defectos_primer_grupo !== undefined) payload.defectos_primer_grupo = Number(defectos_primer_grupo) || 0;
    if (defectos_segundo_grupo !== undefined) payload.defectos_segundo_grupo = Number(defectos_segundo_grupo) || 0;
    if (es_conforme !== undefined) payload.es_conforme = es_conforme;
    delete payload.id;
    return payload;
  }

  async create(data, options = {}) {
    if(data.trilla_id)throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,'Registra la segunda evaluación desde la recepción de trilla asignada',null,422);
    const refs = await this.resolveReferences(data);
    const payload = this.normalize({ ...data, ...refs }, true);
    const humedad = parseFloat(payload.humedad_porcentaje);

    if (payload.etapa === 'FASE_2_TRILLADORA_DESTINO' && humedad > 12.5) {
      throw new DomainError(
        ERROR_CATALOG.TRILLA_CRITICAL_DEFECT.code,
        'Detección de defecto crítico de sobrehumedad (> 12.5%) en Evaluación 2 de Trilladora',
        `Humedad detectada: ${humedad}%. Lote marcado como NO_CONFORME_TRILLA. Disparar Protocolo de Sustitución.`,
        422
      );
    }

    return await super.create(payload, options);
  }

  async update(id, data, options = {}) {
    const payload = this.normalize(data, false);
    delete payload.trilla_id;
    if (data.laboratorio) {
      const refs = await this.resolveReferences(data);
      if (refs.laboratorio_id) payload.laboratorio_id = refs.laboratorio_id;
    }
    return await super.update(id, payload, options);
  }

  async updateForActor(id,data,actor) {
    return sequelize.transaction(async(transaction)=>{
      const record=await this.getById(id,{transaction});
      const denied=()=>new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code,'No puedes modificar este análisis físico',null,403);
      if(actor.userRole==='LABORATORIO'){
        const [labs]=await sequelize.query('SELECT id FROM personas.laboratorios WHERE usuario_id=:uid AND activo=true',
          {replacements:{uid:actor.userId},transaction});
        if(labs[0]?.id!==record.laboratorio_id)throw denied();
      }else if(actor.userRole==='EMPRESA_EXPORTADORA'){
        if(record.trilla_id)throw denied();
        const [rows]=await sequelize.query(`SELECT p.id FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
          JOIN personas.empresas_exportadoras e ON e.id=COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)
          WHERE p.id=:id AND e.usuario_id=:uid`,{replacements:{id:record.preoferta_id,uid:actor.userId},transaction});
        if(!rows.length)throw denied();
      }else if(actor.userRole!=='ADMINISTRADOR')throw denied();
      if(record.trilla_id){
        const [operations]=await sequelize.query('SELECT estado FROM cosechas.trillas WHERE id=:id FOR UPDATE',
          {replacements:{id:record.trilla_id},transaction});
        if(operations[0]?.estado!=='en_evaluacion')throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,'La trilla ya comenzó; su informe no puede modificarse',null,422);
      }
      const payload=this.normalize(data,false);
      for(const field of ['trilla_id','preoferta_id','laboratorio_id','etapa','codigo_analisis'])delete payload[field];
      if(record.trilla_id && Number(payload.humedad_porcentaje??record.humedad_porcentaje)>12.5){
        payload.es_conforme=false;payload.motivo_no_conformidad='Humedad superior al límite de trilla configurado (12.5 %)';
      }
      return record.update(payload,{transaction});
    });
  }

  async getByPreoferta(preofertaId) {
    return await this.repository.findByPreofertaId(preofertaId);
  }

  async getAll(query = {}, actor = null) {
    if (actor?.userRole !== 'LABORATORIO') return super.getAll(query);
    const [rows] = await sequelize.query('SELECT id FROM personas.laboratorios WHERE usuario_id = :uid AND activo = true LIMIT 1',
      { replacements: { uid: actor.userId } });
    if (!rows[0]) return { data: [], meta: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
    const laboratorioId = rows[0].id;
    const result = await super.getAll({ ...query, laboratorio_id: laboratorioId });
    if (!result.data.length) return result;
    const [origins] = await sequelize.query(`
      SELECT e.id, f.nombre_finca AS finca_origen,
        NULLIF(TRIM(CONCAT_WS(' ', c.nombres, c.apellidos)), '') AS caficultor_origen,
        v.nombre AS variedad_origen
      FROM calidad.evaluaciones_fisicas e
      LEFT JOIN cosechas.preofertas p ON p.id = e.preoferta_id
      LEFT JOIN agronomia.fincas f ON f.id = p.finca_id
      LEFT JOIN personas.caficultores c ON c.id = p.caficultor_id
      LEFT JOIN agronomia.variedades_cafe v ON v.id = p.variedad_id
      WHERE e.id IN (:ids) AND e.laboratorio_id = :laboratorioId`,
      { replacements: { ids: result.data.map(row => row.id), laboratorioId } });
    const originById = new Map(origins.map(origin => [origin.id, origin]));
    return { ...result, data: result.data.map(row => ({
      ...(row.toJSON ? row.toJSON() : row),
      finca_origen: null, caficultor_origen: null, variedad_origen: null,
      ...originById.get(row.id),
    })) };
  }
}

export default EvaluacionFisicaService;
