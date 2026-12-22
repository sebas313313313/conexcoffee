import { Op } from 'sequelize';
import { LegacyPrecintosService, assertLegacyQrEnabled, legacyQrEnabled } from './LegacyPrecintosService.js';
import { prepararQrPreoferta } from './prepararQrPreoferta.js';
import BaseService from '../../baseService.js';
import { sequelize } from '../../../config/database.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import SacoCafe from '../../sacos_cafe/SacoCafe.js';

const invalid = (message) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
const forbidden = (message) => new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code, message, null, 403);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class InventarioPrecintoQrService extends BaseService {
  constructor(repository) { super(repository, 'Precinto con Doble QR'); }

  async empresaDe(actor, transaction) {
    if (actor.rol_principal !== 'EMPRESA_EXPORTADORA') throw forbidden('Se requiere una empresa exportadora');
    const [rows] = await sequelize.query(
      'SELECT id FROM personas.empresas_exportadoras WHERE usuario_id = :userId LIMIT 1',
      { replacements: { userId: actor.id }, transaction }
    );
    if (!rows.length) throw invalid('La sesión no tiene una empresa asociada');
    return rows[0].id;
  }

  async tecnicoDe(actor, transaction) {
    if (actor.rol_principal !== 'ASISTENTE_TECNICO') throw forbidden('Se requiere un asistente técnico');
    const [rows] = await sequelize.query(
      'SELECT id, empresa_id FROM personas.asistentes_tecnicos WHERE usuario_id = :userId AND activo = true LIMIT 1',
      { replacements: { userId: actor.id }, transaction }
    );
    if (!rows.length) throw forbidden('No hay un técnico activo asociado a la sesión');
    return rows[0];
  }

  async prepararPreoferta(actor, input) { return prepararQrPreoferta.call(this, actor, input); }

  async crearLote(actor, input) {
    assertLegacyQrEnabled();
    return LegacyPrecintosService.prototype.crearLote.call(this, actor, input);
  }

  async entregarLote(actor, input) {
    assertLegacyQrEnabled();
    return LegacyPrecintosService.prototype.entregarLote.call(this, actor, input);
  }

  async vincularSaco(actor, input) {
    assertLegacyQrEnabled();
    return LegacyPrecintosService.prototype.vincularSaco.call(this, actor, input);
  }

  async listar(actor, query = {}) {
    let where;
    if (actor.rol_principal === 'EMPRESA_EXPORTADORA') {
      where = { empresa_id: await this.empresaDe(actor) };
    } else if (actor.rol_principal === 'ASISTENTE_TECNICO') {
      const tecnico = await this.tecnicoDe(actor);
      where = { asistente_tecnico_id: tecnico.id, empresa_id: tecnico.empresa_id };
    } else if (actor.rol_principal === 'ADMINISTRADOR') {
      where = {};
    } else throw forbidden('No tienes acceso al inventario de precintos');
    if (!legacyQrEnabled() || query.preoferta_id) where.codigo_lote_fabricacion = { [Op.like]: 'PRE-%' };
    if (query.preoferta_id) {
      if (!UUID.test(String(query.preoferta_id))) throw invalid('Selecciona una preoferta válida');
      const [matches] = await sequelize.query(`SELECT q.id FROM logistica.inventario_precintos_qr q
        LEFT JOIN logistica.sacos_cafe s ON s.precinto_id=q.id
        WHERE s.preoferta_id=:id OR q.muestra_preoferta_id=:id`, { replacements: { id: query.preoferta_id } });
      where.id = matches.map(r => r.id);
    }
    const result = await this.repository.findAll({ page: query.page, limit: query.limit, where,
      attributes: { exclude: ['token_qr_interno'] } });
    const rows = result.rows.map((row) => row.toJSON ? row.toJSON() : row);
    const ids = rows.map((row) => row.id);
    if (!ids.length) return { data: rows, meta: result.meta };
    const [vinculos] = await sequelize.query(
      `SELECT s.precinto_id, p.codigo_preoferta,s.preoferta_id,s.peso_neto_kg,s.numero_saco_consecutivo
       FROM logistica.sacos_cafe s
       JOIN cosechas.preofertas p ON p.id = s.preoferta_id
       WHERE s.precinto_id IN (:ids)
       UNION ALL SELECT q.id AS precinto_id,p.codigo_preoferta,q.muestra_preoferta_id AS preoferta_id,NULL AS peso_neto_kg,NULL AS numero_saco_consecutivo
       FROM logistica.inventario_precintos_qr q JOIN cosechas.preofertas p ON p.id=q.muestra_preoferta_id
       WHERE q.id IN (:ids)`,
      { replacements: { ids } }
    );
    const ofertas = new Map(vinculos.map((v) => [v.precinto_id, v]));
    const [envios]=rows.some(row=>row.muestra_destino==='COMERCIAL') ? await sequelize.query(
      `SELECT e.precinto_id,e.codigo,e.broker_id,b.nombre_empresa AS broker_nombre,e.fecha_despacho,e.recibido_en
       FROM logistica.envios_granel_broker e JOIN personas.brokers b ON b.id=e.broker_id WHERE e.precinto_id IN (:ids)`,
      {replacements:{ids}}) : [[]];
    return { data: rows.map((row) => ({ ...row, ...ofertas.get(row.id), codigo_oferta: ofertas.get(row.id)?.codigo_preoferta || null,
      despacho_broker:envios.find(envio=>envio.precinto_id===row.id) || null })), meta: result.meta };
  }

  async anular(actor, id, motivo) {
    if (!UUID.test(String(id)) || !String(motivo || '').trim()) throw invalid('Indica un precinto y motivo de anulación');
    return sequelize.transaction(async (transaction) => {
      const empresaId = await this.empresaDe(actor, transaction);
      const precinto = await this.repository.model.findOne({ where: { id, empresa_id: empresaId }, transaction, lock: transaction.LOCK.UPDATE });
      if (!precinto || !['EN_BODEGA_EMPRESA', 'EN_CUSTODIA_TECNICO'].includes(precinto.estado)) {
        throw invalid('Solo se pueden anular precintos sin vincular a sacos o muestras');
      }
      await precinto.update({ estado: 'DANADO_ANULADO', motivo_anulacion: motivo.trim() }, { transaction });
      return { id, estado: 'DANADO_ANULADO' };
    });
  }

  async preofertaDelTecnico(preofertaId, tecnico, transaction) {
    const [rows] = await sequelize.query(`SELECT p.id FROM cosechas.preofertas p
      JOIN personas.caficultores c ON c.id=p.caficultor_id
      WHERE p.id=:preofertaId AND p.asistente_tecnico_id=:tecnicoId
        AND COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresaId
      FOR UPDATE OF p`, {
      replacements: { preofertaId, tecnicoId: tecnico.id, empresaId: tecnico.empresa_id }, transaction,
    });
    if (!rows.length) throw invalid('La preoferta no está asignada a este técnico o no pertenece a su empresa');
    return rows[0];
  }

  async corregirVinculo(actor, token, input) {
    const preofertaId = input?.preoferta_id;
    const peso = Number(input?.peso_neto_kg);
    if (!UUID.test(String(token)) || !UUID.test(String(preofertaId)) || !Number.isFinite(peso) ||
        peso <= 0 || peso > 999.99 || Math.abs(peso * 100 - Math.round(peso * 100)) > 0.000001) {
      throw invalid('Indica una preoferta y un peso válido de hasta 999,99 kg');
    }
    return sequelize.transaction(async (transaction) => {
      const tecnico = await this.tecnicoDe(actor, transaction);
      await this.preofertaDelTecnico(preofertaId, tecnico, transaction);
      const precinto = await this.repository.model.findOne({
        where: { token_qr_externo: token, empresa_id: tecnico.empresa_id,
          asistente_tecnico_id: tecnico.id, estado: 'VINCULADO_A_SACO' },
        transaction, lock: transaction.LOCK.UPDATE,
      });
      if (!precinto) throw forbidden('El precinto no está vinculado bajo tu custodia');
      const saco = await SacoCafe.findOne({ where: { precinto_id: precinto.id }, transaction, lock: transaction.LOCK.UPDATE });
      if (!saco) throw invalid('No se encontró el saco de este precinto');
      if (saco.estado_saco !== 'SELLADO_EN_FINCA') throw invalid('Solo se puede corregir el saco mientras permanece sellado en finca');
      if (saco.preoferta_id !== preofertaId) {
        if (!legacyQrEnabled() || String(precinto.codigo_lote_fabricacion || '').startsWith('PRE-')) throw invalid('El QR pertenece a otra preoferta');
        const consecutivo = Number(await SacoCafe.max('numero_saco_consecutivo', { where: { preoferta_id: preofertaId }, transaction }) || 0) + 1;
        await saco.update({ preoferta_id: preofertaId, numero_saco_consecutivo: consecutivo, peso_neto_kg: peso }, { transaction });
      } else await saco.update({ peso_neto_kg: peso }, { transaction });
      return { saco_id: saco.id, preoferta_id: preofertaId, peso_neto_kg: peso };
    });
  }
}
export default InventarioPrecintoQrService;
