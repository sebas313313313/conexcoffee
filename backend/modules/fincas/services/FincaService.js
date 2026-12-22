import { pickInput } from '../../../middleware/requestInput.js';
import { resourceFields } from '../../../middleware/requestContracts.js';
import { Op } from 'sequelize';
import BaseService from '../../baseService.js';
import { sequelize } from '../../../config/database.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import { normalizeFincaGallery } from '../galeria.js';

const IS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CERTIFICATE_BYTES = 3 * 1024 * 1024;

function parseCertificate(file) {
  const invalid = () => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, 'Adjunta una certificación PDF válida de hasta 3 MB.', 'certificacion_pdf', 422);
  const { nombre, base64 } = pickInput(file, ['nombre', 'base64']);
  if (typeof nombre !== 'string' || nombre.length > 200 || !/^[^/\\\x00-\x1f\x7f]+\.pdf$/i.test(nombre)
    || typeof base64 !== 'string' || base64.length > Math.ceil(MAX_CERTIFICATE_BYTES / 3) * 4
    || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw invalid();

  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > MAX_CERTIFICATE_BYTES || !bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))
    || !bytes.subarray(-1024).includes(Buffer.from('%%EOF'))) throw invalid();
  return { certificacion_pdf_nombre: nombre, certificacion_pdf_bytes: bytes };
}

class FincaService extends BaseService {
  /**
   * @param {import('../repository/FincaRepository.js').default} repository
   */
  constructor(repository) {
    super(repository, 'Finca Cafetera');
  }

  async empresasDeCaficultores(ids) {
    if (!ids.length) return [];
    const [rows] = await sequelize.query(`SELECT c.id AS caficultor_id,
      e.id AS empresa_exportadora_id, e.razon_social AS empresa_nombre
      FROM personas.caficultores c LEFT JOIN personas.empresas_exportadoras e ON e.id=c.empresa_exportadora_id
      WHERE c.id IN (:ids)`, { replacements: { ids } });
    return rows;
  }

  async empresaVinculada(actor) {
    if (actor?.userRole !== 'CAFICULTOR') throw new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code, 'Esta consulta corresponde al caficultor autenticado', null, 403);
    const [rows] = await sequelize.query(`SELECT e.id, e.razon_social AS nombre
      FROM personas.caficultores c JOIN personas.empresas_exportadoras e ON e.id=c.empresa_exportadora_id
      WHERE c.usuario_id=:uid`, { replacements: { uid: actor.userId } });
    return rows;
  }

  async conEmpresa(records) {
    const plain = records.map(item => item.toJSON ? item.toJSON() : item);
    const companies = await this.empresasDeCaficultores([...new Set(plain.map(item => item.caficultor_id).filter(Boolean))]);
    return plain.map(item => {
      const company = companies.find(row => row.caficultor_id === item.caficultor_id);
      return { ...item, empresa_exportadora_id: company?.empresa_exportadora_id ?? null, empresa_nombre: company?.empresa_nombre ?? null };
    });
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
      const [rows] = await sequelize.query(
        `SELECT c.id FROM personas.caficultores c
         JOIN personas.empresas_exportadoras e ON e.id = c.empresa_exportadora_id
         WHERE e.usuario_id = :uid`,
        { replacements: { uid: actor.userId } }
      );
      const ids = rows.map((r) => r.id);
      if (!ids.length) {
        return { data: [], meta: { page: 1, limit: 20, totalRecords: 0, totalPages: 0 } };
      }
      filters.caficultor_id = { [Op.in]: ids };
    }

    const result = await this.repository.findAll({
      page,
      limit,
      where: filters,
    });
    return { data: await this.conEmpresa(result.rows), meta: result.meta };
  }

  async resolveCaficultorId(data = {}, actor = null) {
    if (actor?.userRole === 'CAFICULTOR') {
      const [own] = await sequelize.query(
        `SELECT id FROM personas.caficultores WHERE usuario_id = :uid LIMIT 1`,
        { replacements: { uid: actor.userId } }
      );
      if (own?.[0]?.id) return own[0].id;
      throw new DomainError(ERROR_CATALOG.NOT_FOUND.code, 'No se encontró el perfil del caficultor autenticado', null, 404);
    }
    if (data.caficultor_id && IS_UUID.test(data.caficultor_id)) return data.caficultor_id;
    if (data.caficultor) {
      const [byName] = await sequelize.query(
        `SELECT id FROM personas.caficultores WHERE (nombres || ' ' || apellidos) ILIKE :q LIMIT 1`,
        { replacements: { q: `%${data.caficultor}%` } }
      );
      if (byName?.[0]?.id) return byName[0].id;
    }
    const [first] = await sequelize.query(`SELECT id FROM personas.caficultores LIMIT 1`);
    return first?.[0]?.id || null;
  }

  normalize(data = {}, isCreate = false) {
    const nombre_finca = data.nombre_finca || data.nombre || (isCreate ? 'Finca Cafetera' : undefined);
    const departamento = data.departamento || (isCreate ? 'Cauca' : undefined);
    const municipio = data.municipio || (isCreate ? 'Popayán' : undefined);
    const vereda = data.vereda || (isCreate ? 'Vereda Central' : undefined);
    const rawAltitud = data.altitud_msnm ?? data.altura;
    const altitud_msnm =
      rawAltitud !== undefined
        ? Number(rawAltitud)
        : isCreate
          ? 1750
          : undefined;
    const areaCafeAnterior = data.area_cafe_hectareas ?? data.areaCafe;
    const rawArea = data.area_total_hectareas ?? data.areaTotal ?? (areaCafeAnterior != null
      ? Number(areaCafeAnterior) + Number(data.area_otros_cultivos_hectareas ?? data.areaOtrosCultivos ?? 0)
        + Number(data.area_protegida_hectareas ?? data.areaConservacion ?? 0) : undefined);
    const area_total_hectareas =
      rawArea !== undefined ? Number(rawArea) : isCreate ? 3.5 : undefined;
    const rawConservacion = data.area_protegida_hectareas ?? data.areaConservacion;
    const area_protegida_hectareas =
      rawConservacion !== undefined ? Number(rawConservacion) : undefined;

    const validManejos = ['ORGANICO', 'CONVENCIONAL', 'EN_TRANSICION'];
    const tipo_manejo = validManejos.includes(data.tipo_manejo)
      ? data.tipo_manejo
      : isCreate
        ? 'CONVENCIONAL'
        : undefined;
    const historia_familiar = data.historia_familiar ?? undefined;

    const payload = pickInput(data, resourceFields['fincas']);
    if (areaCafeAnterior != null) payload.area_cafe_hectareas = Number(areaCafeAnterior);
    delete payload.areaCafe;
    for (const field of ['latitud', 'longitud']) {
      if (payload[field] === '' || (typeof payload[field] === 'string' && !payload[field].trim())) payload[field] = null;
    }
    if (data.area_otros_cultivos_hectareas !== undefined || data.areaOtrosCultivos !== undefined) payload.area_otros_cultivos_hectareas = Number(data.area_otros_cultivos_hectareas ?? data.areaOtrosCultivos);
    delete payload.asociacion;
    delete payload.empresa_exportadora_id;
    delete payload.empresa_nombre;
    if (data.logoUrl !== undefined) payload.foto_portada_url = data.foto_portada_url ?? data.logoUrl;
    delete payload.logoUrl;
    if (nombre_finca) payload.nombre_finca = nombre_finca;
    if (departamento) payload.departamento = departamento;
    if (municipio) payload.municipio = municipio;
    if (vereda) payload.vereda = vereda;
    if (altitud_msnm !== undefined) payload.altitud_msnm = altitud_msnm;
    if (area_total_hectareas !== undefined) payload.area_total_hectareas = area_total_hectareas;
    if (area_protegida_hectareas !== undefined) payload.area_protegida_hectareas = area_protegida_hectareas;
    if (tipo_manejo) payload.tipo_manejo = tipo_manejo;
    if (historia_familiar !== undefined) payload.historia_familiar = historia_familiar;
    delete payload.id;
    return payload;
  }

  async create(data, options = {}) {
    const caficultor_id = await this.resolveCaficultorId(data, options);
    const payload = this.normalize({ ...data, caficultor_id }, true);
    Object.assign(payload,normalizeFincaGallery(payload));
    this.validateEdition(payload);
    if (data.certificacion_pdf != null) Object.assign(payload, parseCertificate(data.certificacion_pdf));
    const saved = await super.create(payload, { ...options, logging: false });
    const { certificacion_pdf_bytes: _certificacion, ...record } = saved.toJSON();
    return (await this.conEmpresa([record]))[0];
  }

  async certificate(id, actor) {
    if (actor.userRole !== 'CAFICULTOR') throw new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code,
      'La certificación está disponible para el titular de la finca.', null, 403);
    const caficultorId = await this.resolveCaficultorId({}, actor);
    const finca = IS_UUID.test(id) && await this.repository.findCertificate(id, caficultorId);
    if (!finca?.certificacion_pdf_bytes) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code,
      'No se encontró la certificación de esta finca.', null, 404);
    return { nombre: finca.certificacion_pdf_nombre, bytes: finca.certificacion_pdf_bytes };
  }

  async update(id, data, options = {}) {
    const payload = this.normalize(data, false);
    const current = await this.getById(id);
    if (options.userRole === 'CAFICULTOR') {
      const own = await this.resolveCaficultorId({}, options);
      if (current.caficultor_id !== own) throw new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code, 'Esta finca no pertenece a tu cuenta', null, 403);
    }
    delete payload.caficultor_id;
    Object.assign(payload,normalizeFincaGallery(payload,current.toJSON ? current.toJSON() : current));
    const merged = { ...(current.toJSON ? current.toJSON() : current), ...payload };
    this.validateEdition(merged);
    const saved = await super.update(id, payload, options);
    return (await this.conEmpresa([saved]))[0];
  }

  validateEdition(data) {
    const fail = message => { throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422); };
    for (const [field,max] of [['nombre_finca',100],['departamento',50],['municipio',50],['vereda',100]]) {
      if (data[field] !== undefined && (typeof data[field] !== 'string' || !data[field].trim() || data[field].length>max)) fail('Revisa el nombre y la ubicación de la finca');
    }
    if (!Number.isInteger(Number(data.altitud_msnm)) || Number(data.altitud_msnm)<800 || Number(data.altitud_msnm)>2800) fail('La altura debe ser un número entero entre 800 y 2800 msnm');
    for (const [field, min, max] of [['area_total_hectareas',0.01,9999.99],['area_protegida_hectareas',0,9999.99],['area_otros_cultivos_hectareas',0,9999.99],['area_cafe_hectareas',0,9999.99]]) {
      if (data[field] != null && (!Number.isFinite(Number(data[field])) || Number(data[field])<min || Number(data[field])>max)) fail('Revisa las áreas de la finca; deben ser valores válidos en hectáreas');
    }
    const sum = Number(data.area_otros_cultivos_hectareas || 0)+Number(data.area_protegida_hectareas || 0);
    if (sum > Number(data.area_total_hectareas)+0.000001) fail('La suma de otros cultivos y conservación no puede superar el área total');
    for (const [field,min,max] of [['latitud',-90,90],['longitud',-180,180]]) {
      if (data[field] != null && (!Number.isFinite(Number(data[field])) || Number(data[field])<min || Number(data[field])>max)) fail('Las coordenadas de la finca no son válidas');
    }
  }

  async getFincasByCaficultor(caficultorId) {
    return await this.repository.findByCaficultorId(caficultorId);
  }
}

export default FincaService;
