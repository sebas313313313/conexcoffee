import { randomUUID } from 'node:crypto';
import { sequelize } from '../../../config/database.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import SacoCafe from '../../sacos_cafe/SacoCafe.js';
import { assertPrecintoDisponible, precintoWhere } from '../precintoInput.js';

const invalid = message => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const legacyQrEnabled = () => process.env.LEGACY_QR_ENABLED !== 'false';
export function assertLegacyQrEnabled() {
  if (!legacyQrEnabled()) throw invalid('Esta versión del formulario QR debe actualizarse para preparar los códigos por preoferta');
}

// Adaptador temporal de los contratos anteriores. Se ejecuta con el mismo servicio,
// repositorio, autorización por empresa/técnico y transacciones del flujo original.
export class LegacyPrecintosService {
  async crearLote(actor, input) {
    const { cantidad: rawCantidad, tipo_precinto = 'SACO' } = input || {};
    const cantidad = Number(rawCantidad);
    if (!['SACO','MUESTRA'].includes(tipo_precinto)) throw invalid('Selecciona precintos de tipo Saco o Muestra');
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 500) throw invalid('La cantidad debe estar entre 1 y 500');
    // Referencia interna de generación; no representa un lote de café.
    const codigo = `GEN-${randomUUID()}`;
    const frontendBase = (process.env.FRONTEND_URL ||
      (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173')).replace(/\/$/, '');
    if (!/^https?:\/\//.test(frontendBase)) throw invalid('Configura FRONTEND_URL para generar URLs públicas de trazabilidad');
    return sequelize.transaction(async (transaction) => {
      const empresaId = await this.empresaDe(actor, transaction);
      const items = Array.from({ length: cantidad }, () => {
        const externo = randomUUID();
        return {
          empresa_id: empresaId,
          tipo_precinto,
          codigo_lote_fabricacion: codigo,
          codigo_suncho_precinto: `PX-${randomUUID()}`,
          token_qr_externo: externo,
          token_qr_interno: randomUUID(),
          url_publica_trazabilidad: `${frontendBase}/trazabilidad/${externo}`,
          estado: 'EN_BODEGA_EMPRESA',
        };
      });
      const created = await this.repository.model.bulkCreate(items, { transaction, returning: true });
      return { cantidad: created.length, codigo_lote_fabricacion: codigo, tipo_precinto };
    });
  }


  async entregarLote(actor, input) {
    const ids = input?.precinto_ids;
    const tecnicoId = input?.asistente_tecnico_id;
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 500 || new Set(ids).size !== ids.length ||
        ids.some((id) => !UUID.test(String(id))) || !UUID.test(String(tecnicoId))) {
      throw invalid('Selecciona entre 1 y 500 precintos únicos y un técnico válido');
    }
    return sequelize.transaction(async (transaction) => {
      const empresaId = await this.empresaDe(actor, transaction);
      const [tecnicos] = await sequelize.query(
        'SELECT id FROM personas.asistentes_tecnicos WHERE id = :tecnicoId AND empresa_id = :empresaId AND activo = true LIMIT 1',
        { replacements: { tecnicoId, empresaId }, transaction }
      );
      if (!tecnicos.length) throw invalid('El técnico no pertenece a tu empresa o está inactivo');
      const precintos = await this.repository.model.findAll({
        where: { id: ids, empresa_id: empresaId }, transaction, lock: transaction.LOCK.UPDATE,
      });
      if (precintos.length !== ids.length || precintos.some((p) => p.estado !== 'EN_BODEGA_EMPRESA')) {
        throw invalid('Todos los precintos deben estar disponibles en la bodega de tu empresa');
      }
      await this.repository.model.update({ asistente_tecnico_id: tecnicoId,
        estado: 'EN_CUSTODIA_TECNICO', fecha_entrega_tecnico: new Date() },
      { where: { id: ids, empresa_id: empresaId, estado: 'EN_BODEGA_EMPRESA' }, transaction });
      return { entregados: ids.length, asistente_tecnico_id: tecnicoId };
    });
  }


  async vincularSaco(actor, input) {
    const { token_qr_externo, preoferta_id: preofertaId, peso_neto_kg } = input || {};
    const selector = precintoWhere(token_qr_externo);
    const peso = Number(peso_neto_kg);
    if (!UUID.test(String(preofertaId)) || !Number.isFinite(peso) ||
        peso <= 0 || peso > 999.99 || Math.abs(peso * 100 - Math.round(peso * 100)) > 0.000001) {
      throw invalid('Indica un QR, una preoferta y un peso válido de hasta 999,99 kg');
    }
    return sequelize.transaction(async (transaction) => {
      const tecnico = await this.tecnicoDe(actor, transaction);
      // El bloqueo de preoferta primero serializa el consecutivo y coincide con
      // el orden de bloqueo utilizado al cerrar las muestras duales.
      await this.preofertaDelTecnico(preofertaId, tecnico, transaction);
      const precinto = await this.repository.model.findOne({
        where: { ...selector, empresa_id: tecnico.empresa_id,
          asistente_tecnico_id: tecnico.id }, transaction, lock: transaction.LOCK.UPDATE,
      });
      assertPrecintoDisponible(precinto, 'SACO');
      const consecutivo = Number(await SacoCafe.max('numero_saco_consecutivo', {
        where: { preoferta_id: preofertaId }, transaction,
      }) || 0) + 1;
      const saco = await SacoCafe.create({ preoferta_id: preofertaId, precinto_id: precinto.id,
        asistente_tecnico_vinculo_id: tecnico.id, numero_saco_consecutivo: consecutivo,
        peso_neto_kg: peso, estado_saco: 'SELLADO_EN_FINCA' }, { transaction });
      await precinto.update({ estado: 'VINCULADO_A_SACO' }, { transaction });
      return { saco_id: saco.id, precinto_id: precinto.id, numero_saco_consecutivo: consecutivo };
    });
  }


}
