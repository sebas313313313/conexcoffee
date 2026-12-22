import { Op } from 'sequelize';
import BaseService from '../../baseService.js';
import { pickInput } from '../../../middleware/requestInput.js';
import { resourceFields } from '../../../middleware/requestContracts.js';
import { parseAnalisisAdjuntos, tiposAnalisis } from '../analisisAdjuntos.js';
import { sequelize } from '../../../config/database.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import PreofertaWorkflowService from './PreofertaWorkflowService.js';
import webPushService from '../../../services/WebPushService.js';

const IS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAP_PROCESO = {
  LAVADO: 'LAVADO',
  NATURAL: 'NATURAL',
  HONEY: 'HONEY',
  ANAEROBICO: 'ANAEROBICO',
  'ANAERÓBICO': 'ANAEROBICO',
  DOBLE_FERMENTACION: 'DOBLE_FERMENTACION',
  'DOBLE FERMENTACIÓN': 'DOBLE_FERMENTACION',
};

const MAP_SECADO = {
  SOL_MARQUESINA: 'SOL_MARQUESINA',
  'SECADO AL SOL': 'SOL_MARQUESINA',
  SOL_PATIO: 'SOL_PATIO',
  SILO_MECANICO: 'SILO_MECANICO',
  'SECADO MECÁNICO': 'SILO_MECANICO',
  MECANICO_DINAMICO: 'SILO_MECANICO',
  MECANICO_ESTATICO: 'SILO_MECANICO',
  MECANICO_DESHUMIDIFICACION: 'SILO_MECANICO',
  SOLAR: 'SOL_MARQUESINA',
  CAMA_AFRICANA: 'CAMA_AFRICANA',
  'CAMAS AFRICANAS': 'CAMA_AFRICANA',
};

const MAP_ESTADO = {
  OFERTA_PUBLICADA: 'OFERTA_PUBLICADA',
  OFERTA_DIRECTA_ASIGNADA: 'OFERTA_DIRECTA_ASIGNADA',
  EN_INSPECCION_CAMPO: 'EN_INSPECCION_CAMPO',
  PENDIENTE_EVALUACION_LAB: 'PENDIENTE_EVALUACION_LAB',
  OFERTA_LIBRE: 'OFERTA_LIBRE',
  EN_NEGOCIACION: 'EN_NEGOCIACION',
  CONTRATADA: 'CONTRATADA',
  RECHAZADA_CALIDAD: 'RECHAZADA_CALIDAD',
  EXPIRADA: 'EXPIRADA',
  CANCELADA: 'CANCELADA',
  Pendiente: 'OFERTA_DIRECTA_ASIGNADA',
  'En Evaluación': 'PENDIENTE_EVALUACION_LAB',
  Asignada: 'EN_INSPECCION_CAMPO',
  Aprobada: 'OFERTA_PUBLICADA',
  Aceptada: 'OFERTA_PUBLICADA',
  Publicada: 'OFERTA_PUBLICADA',
  Rechazada: 'RECHAZADA_CALIDAD',
  Disponible: 'OFERTA_LIBRE',
  Reservada: 'EN_NEGOCIACION',
};

class PreofertaService extends BaseService {
  /**
   * @param {import('../repository/PreofertaRepository.js').default} repository
   */
  constructor(repository) {
    super(repository, 'Preoferta de Cosecha');
  }

  async getAll(queryParams = {}, actor = null) {
    const { page, limit, sort, ...filters } = queryParams;
    if (actor?.userRole === 'CAFICULTOR') {
      const [rows] = await sequelize.query(
        `SELECT id FROM personas.caficultores WHERE usuario_id = :uid LIMIT 1`,
        { replacements: { uid: actor.userId } }
      );
      if (!rows?.[0]?.id) {
        return { data: [], meta: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
      }
      filters.caficultor_id = rows[0].id;
    } else if (actor?.userRole === 'EMPRESA_EXPORTADORA') {
      const [empRows] = await sequelize.query(
        `SELECT id FROM personas.empresas_exportadoras WHERE usuario_id = :uid LIMIT 1`,
        { replacements: { uid: actor.userId } }
      );
      const empresaId = empRows?.[0]?.id;
      if (!empresaId) {
        return { data: [], meta: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
      }
      const [cafRows] = await sequelize.query(
        `SELECT id FROM personas.caficultores WHERE empresa_exportadora_id = :empresaId`,
        { replacements: { empresaId } }
      );
      const cafIds = cafRows.map((r) => r.id);
      filters[Op.or] = [
        { empresa_aliada_asignada_id: empresaId },
        ...(cafIds.length
          ? [{ empresa_aliada_asignada_id: null, caficultor_id: { [Op.in]: cafIds } }]
          : []),
      ];
    } else if (actor?.userRole === 'ASISTENTE_TECNICO') {
      const [rows] = await sequelize.query(
        'SELECT id FROM personas.asistentes_tecnicos WHERE usuario_id = :uid AND activo = true LIMIT 1',
        { replacements: { uid: actor.userId } }
      );
      if (!rows[0]) return { data: [], meta: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
      filters.asistente_tecnico_id = rows[0].id;
    } else if (actor?.userRole === 'LABORATORIO') {
      const [rows] = await sequelize.query(
        'SELECT id FROM personas.laboratorios WHERE usuario_id = :uid AND activo = true LIMIT 1',
        { replacements: { uid: actor.userId } });
      if (!rows[0]) return { data: [], meta: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
      filters.laboratorio_asignado_id = rows[0].id;
    }

    const result = await this.repository.findAll({
      page,
      limit,
      where: filters,
    });
    const snapshots = await new PreofertaWorkflowService().snapshots(result.rows.map((row) => row.id));
    const flowById = new Map(snapshots.map((row) => [row.id, row]));
    const fincas = actor?.userRole === 'ASISTENTE_TECNICO'
      ? await this.repository.findFincasAsignadas(result.rows.map(row => row.id), filters.asistente_tecnico_id) : [];
    const fincaById = new Map(fincas.map(row => [row.id, row]));
    return { data: result.rows.map((row) => ({ ...(row.toJSON ? row.toJSON() : row), ...flowById.get(row.id),
      ...(actor?.userRole === 'ASISTENTE_TECNICO' ? {
        finca_asignada: fincaById.get(row.id)?.finca_asignada ?? null,
        productor_asignado: fincaById.get(row.id)?.productor_asignado ?? null,
      } : {}),
    })), meta: result.meta };
  }

  async resolveIds(data = {}) {
    let finca_id = data.finca_id && IS_UUID.test(String(data.finca_id)) ? data.finca_id : null;
    let caficultor_id =
      data.caficultor_id && IS_UUID.test(String(data.caficultor_id)) ? data.caficultor_id : null;

    if (!finca_id && data.loteId && IS_UUID.test(String(data.loteId))) {
      const [loteRows] = await sequelize.query(
        `SELECT finca_id FROM agronomia.lotes_cultivo WHERE id = :id LIMIT 1`,
        { replacements: { id: data.loteId } }
      );
      if (loteRows?.[0]?.finca_id) finca_id = loteRows[0].finca_id;
    }

    if (!finca_id) {
      const [fRows] = await sequelize.query(`SELECT id, caficultor_id FROM agronomia.fincas LIMIT 1`);
      if (fRows?.[0]) {
        finca_id = fRows[0].id;
        if (!caficultor_id) caficultor_id = fRows[0].caficultor_id;
      }
    }

    if (!caficultor_id && finca_id) {
      const [fRows] = await sequelize.query(
        `SELECT caficultor_id FROM agronomia.fincas WHERE id = :id LIMIT 1`,
        { replacements: { id: finca_id } }
      );
      if (fRows?.[0]?.caficultor_id) caficultor_id = fRows[0].caficultor_id;
    }

    if (!caficultor_id) {
      const [cRows] = await sequelize.query(`SELECT id FROM personas.caficultores LIMIT 1`);
      if (cRows?.[0]?.id) caficultor_id = cRows[0].id;
    }

    let variedad_id = data.variedad_id && !isNaN(Number(data.variedad_id)) ? Number(data.variedad_id) : null;
    if (!variedad_id && data.variedad) {
      const [vRows] = await sequelize.query(
        `SELECT id FROM agronomia.variedades_cafe WHERE nombre ILIKE :q LIMIT 1`,
        { replacements: { q: `%${data.variedad}%` } }
      );
      if (vRows?.[0]?.id) variedad_id = vRows[0].id;
    }
    if (!variedad_id) {
      const [vRows] = await sequelize.query(`SELECT id FROM agronomia.variedades_cafe LIMIT 1`);
      variedad_id = vRows?.[0]?.id || 1;
    }

    return { finca_id, caficultor_id, variedad_id };
  }

  normalize(data = {}, isCreate = false) {
    const rawProceso = String(
      data.proceso || data.procesoCosecha || data.proceso_postcosecha || ''
    )
      .toUpperCase()
      .trim();
    const proceso =
      MAP_PROCESO[rawProceso] ||
      (rawProceso.includes('NATURAL')
        ? 'NATURAL'
        : rawProceso.includes('HONEY')
          ? 'HONEY'
          : rawProceso.includes('ANAER')
            ? 'ANAEROBICO'
            : rawProceso.includes('DOBLE')
              ? 'DOBLE_FERMENTACION'
              : isCreate
                ? 'LAVADO'
                : undefined);

    const rawSecado = String(data.secado || data.tipoSecado || '').toUpperCase().trim();
    const secado =
      MAP_SECADO[rawSecado] ||
      (rawSecado.includes('CAMA')
        ? 'CAMA_AFRICANA'
        : rawSecado.includes('PATIO')
          ? 'SOL_PATIO'
          : rawSecado.includes('SILO') || rawSecado.includes('MECAN')
            ? 'SILO_MECANICO'
            : isCreate
              ? 'SOL_MARQUESINA'
              : undefined);

    const estado = data.estado ? MAP_ESTADO[data.estado] || 'OFERTA_DIRECTA_ASIGNADA' : undefined;
    const rawKg = data.cantidad_kg ?? data.cantidadKg ?? data.cantidad;
    const cantidad_kg = rawKg !== undefined ? parseFloat(rawKg) || 500 : isCreate ? 500 : undefined;
    const rawPrecio = data.precio_esperado_cop ?? data.precioEstimadoCop ?? data.precio_estimado_cop;
    const precio_esperado_cop =
      rawPrecio !== undefined ? parseFloat(rawPrecio) || 2500000 : isCreate ? 2500000 : undefined;
    const today = new Date().toISOString().slice(0, 10);
    const fecha_recoleccion =
      data.fecha_recoleccion || data.fechaProduccion || data.fecha_produccion || (isCreate ? today : undefined);
    const fecha_almacenamiento_pos_secado =
      data.fecha_almacenamiento_pos_secado ||
      data.fechaProduccion ||
      data.fecha_produccion ||
      (isCreate ? today : undefined);

    // El código/estado también pueden provenir de operaciones internas; el DTO
    // HTTP impide editar estos campos por el endpoint genérico.
    const payload = pickInput(data, [...resourceFields.preofertas, 'codigo_preoferta', 'estado']);
    if (data.descripcion_proceso !== undefined && data.descripcion_proceso !== null) {
      if (typeof data.descripcion_proceso !== 'string' || data.descripcion_proceso.length > 500) {
        throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
          'La descripción del proceso debe tener hasta 500 caracteres.', 'descripcion_proceso', 422);
      }
      payload.descripcion_proceso = data.descripcion_proceso.trim() || null;
    }
    if (proceso) payload.proceso = proceso;
    if (secado) payload.secado = secado;
    if (estado) payload.estado = estado;
    if (cantidad_kg !== undefined) {
      payload.cantidad_kg = cantidad_kg;
      payload.cantidad_cargas = parseFloat((cantidad_kg / 125).toFixed(2));
    }
    if (precio_esperado_cop !== undefined) payload.precio_esperado_cop = precio_esperado_cop;
    if (fecha_recoleccion) payload.fecha_recoleccion = fecha_recoleccion;
    if (fecha_almacenamiento_pos_secado) {
      payload.fecha_almacenamiento_pos_secado = fecha_almacenamiento_pos_secado;
    }
    delete payload.id;
    return payload;
  }

  /**
   * Crear preoferta con cálculo automático de kilos/cargas y código consecutivo
   */
  async create(data, options = {}) {
    const initialState = this.normalize(data).estado || 'OFERTA_DIRECTA_ASIGNADA';
    if (!['OFERTA_DIRECTA_ASIGNADA','OFERTA_LIBRE'].includes(initialState)) {
      throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, 'Una preoferta nueva debe iniciar su flujo; solo la empresa puede publicarla después de la inspección, el laboratorio y las cataciones', null, 422);
    }
    const year = new Date().getFullYear();
    const count = await this.repository.count();
    const codigo_preoferta =
      data.codigo_preoferta ||
      data.codigo ||
      `PRE-${year}-${String(count + 1 + Math.floor(Math.random() * 900)).padStart(4, '0')}`;

    let origen = data;
    if (options.userRole === 'CAFICULTOR') {
      const { loteId } = data;
      if (!loteId || !IS_UUID.test(String(loteId))) {
        throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, 'Selecciona un lote de café de tu finca.', 'loteId', 422);
      }
      const secado = MAP_SECADO[String(data.secado ?? data.tipoSecado ?? '').trim().toUpperCase()];
      if (!secado) throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
        'Selecciona el tipo de secado en la preoferta.', 'secado', 422);
      const precioIngresado = data.precio_esperado_cop ?? data.precioEstimadoCop ?? data.precio_estimado_cop;
      const precio = typeof precioIngresado === 'number' || typeof precioIngresado === 'string' ? Number(precioIngresado) : NaN;
      if (!(precio >= 0.01 && precio <= 999999999999.99)) throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
        'Ingresa un precio estimado por carga válido.', 'precio_esperado_cop', 422);

      const [rows] = await sequelize.query(`SELECT l.finca_id, f.caficultor_id, l.variedad_id
        FROM agronomia.lotes_cultivo l JOIN agronomia.fincas f ON f.id = l.finca_id
        JOIN personas.caficultores c ON c.id = f.caficultor_id
        WHERE l.id = :loteId AND c.usuario_id = :uid`, {
        replacements: { loteId, uid: options.userId }, transaction: options.transaction,
      });
      const lote = rows[0];
      if (!lote) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code, 'No se encontró el lote en tus fincas.', 'loteId', 404);
      const { finca_id, caficultor_id, variedad_id } = lote;
      origen = { ...data, finca_id, caficultor_id, variedad_id, secado, precio_esperado_cop: precio };
    }
    const ids = await this.resolveIds(origen);
    const payload = this.normalize({ ...origen, ...ids, codigo_preoferta }, true);
    payload.estado=initialState;
    delete payload.asistente_tecnico_id;
    delete payload.laboratorio_asignado_id;
    delete payload.motivo_decision;
    delete payload.fecha_decision;

    const files = options.userRole === 'CAFICULTOR' ? parseAnalisisAdjuntos(data.analisis_adjuntos) : [];
    if (!files.length) return super.create(payload, options);

    const save = async (transaction) => {
      const offer = await super.create(payload, { ...options, transaction, logging: false });
      await this.repository.saveAnalysisFiles(offer.id, files, transaction);
      return offer;
    };
    return options.transaction ? save(options.transaction) : sequelize.transaction(save);
  }

  landingPrice(userId, transaction) {
    return this.repository.findLandingPrice(userId, transaction);
  }

  analysisFiles(id, userId, transaction) {
    if (!IS_UUID.test(id)) return [];
    return this.repository.findAnalysisFiles(id, userId, null, transaction);
  }

  async analysisFile(id, userId, tipo, transaction) {
    const [file] = IS_UUID.test(id) && tiposAnalisis.includes(tipo)
      ? await this.repository.findAnalysisFiles(id, userId, tipo, transaction) : [];
    if (!file) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code, 'No se encontró el análisis adjunto.', null, 404);
    return file;
  }

  async update(id, data, options = {}) {
    const payload = this.normalize(data, false);
    if (options.userRole === 'CAFICULTOR') {
      const [rows] = await sequelize.query(`SELECT 1 FROM cosechas.preofertas p
        JOIN personas.caficultores c ON c.id = p.caficultor_id
        WHERE p.id = :id AND c.usuario_id = :uid`, {
        replacements: { id, uid: options.userId }, transaction: options.transaction,
      });
      if (!rows.length) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code, 'No se encontró la preoferta en tu cuenta.', null, 404);
      delete payload.finca_id;
      delete payload.caficultor_id;
      delete payload.variedad_id;
      delete payload.secado;
    }
    // La asignación solo se modifica mediante la operación autorizada.
    delete payload.asistente_tecnico_id;
    delete payload.laboratorio_asignado_id;
    delete payload.motivo_decision;
    delete payload.fecha_decision;
    if (['OFERTA_PUBLICADA', 'CONTRATADA', 'RECHAZADA_CALIDAD'].includes(payload.estado)) {
      const current = await this.getById(id);
      if (current.estado !== payload.estado) {
        throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, 'Publica la oferta desde la decisión de empresa después de recibir las cataciones', null, 422);
      }
    }
    return await super.update(id, payload, options);
  }

  async asignarTecnico(id, tecnicoId, actor) {
    const invalid = (message) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
    const forbidden = () => new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code, 'No puedes asignar esta preoferta', null, 403);
    if (actor?.userRole !== 'EMPRESA_EXPORTADORA') throw forbidden();
    if (!IS_UUID.test(String(tecnicoId))) throw invalid('Selecciona un asistente técnico válido');
    return sequelize.transaction(async (transaction) => {
      const [empresas] = await sequelize.query(
        'SELECT id FROM personas.empresas_exportadoras WHERE usuario_id = :uid LIMIT 1',
        { replacements: { uid: actor.userId }, transaction }
      );
      const empresaId = empresas[0]?.id;
      if (!empresaId) throw forbidden();
      const preoferta = await this.getById(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (preoferta.empresa_aliada_asignada_id) {
        if (preoferta.empresa_aliada_asignada_id !== empresaId) throw forbidden();
      } else {
        const [caficultores] = await sequelize.query(
          'SELECT id FROM personas.caficultores WHERE id = :cafId AND empresa_exportadora_id = :empresaId',
          { replacements: { cafId: preoferta.caficultor_id, empresaId }, transaction }
        );
        if (!caficultores.length) throw forbidden();
      }
      if (preoferta.asistente_tecnico_id) {
        throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,'Esta preoferta ya tiene un AT asignado. No se puede reemplazar al responsable de la visita',null,409);
      }
      const [avance] = await sequelize.query(`SELECT
        EXISTS(SELECT 1 FROM cosechas.inspecciones_finca WHERE preoferta_id=:id) AS tiene_inspeccion,
        EXISTS(SELECT 1 FROM calidad.evaluaciones_fisicas WHERE preoferta_id=:id) AS tiene_analisis`,
        { replacements: { id }, transaction });
      if (preoferta.laboratorio_asignado_id || avance[0]?.tiene_inspeccion || avance[0]?.tiene_analisis) {
        throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,'No se puede asignar un AT: la preoferta ya tiene una inspección o avanzó al laboratorio',null,409);
      }
      if (!['OFERTA_DIRECTA_ASIGNADA', 'EN_INSPECCION_CAMPO', 'PENDIENTE_EVALUACION_LAB'].includes(preoferta.estado)) {
        const message = preoferta.estado === 'OFERTA_LIBRE'
          ? 'Acepta primero la oferta libre para asignarle un asistente técnico'
          : `No se puede asignar un AT a una preoferta en estado ${preoferta.estado}`;
        throw invalid(message);
      }
      const [tecnicos] = await sequelize.query(
        'SELECT id FROM personas.asistentes_tecnicos WHERE id = :tecnicoId AND empresa_id = :empresaId AND activo = true',
        { replacements: { tecnicoId, empresaId }, transaction }
      );
      if (!tecnicos.length) throw invalid('El técnico debe estar activo y pertenecer a tu empresa');
      const estado = preoferta.estado === 'OFERTA_DIRECTA_ASIGNADA'
        ? 'EN_INSPECCION_CAMPO' : preoferta.estado;
      const changed=preoferta.asistente_tecnico_id!==tecnicoId;
      const result=await preoferta.update({ asistente_tecnico_id: tecnicoId, estado }, { transaction });
      if(changed)await webPushService.enqueue('AT',id,{transaction,targetIds:[tecnicoId]});
      return result;
    });
  }

  async cambiarEstado(id, nuevoEstado) {
    const preoferta = await this.getById(id);
    const mapped = MAP_ESTADO[nuevoEstado] || nuevoEstado;
    if (['OFERTA_PUBLICADA', 'CONTRATADA', 'RECHAZADA_CALIDAD'].includes(mapped)
      && preoferta.estado !== mapped) {
      throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, 'Publica la oferta desde la decisión de empresa después de recibir las cataciones', null, 422);
    }
    return await preoferta.update({ estado: mapped });
  }
}

export default PreofertaService;
