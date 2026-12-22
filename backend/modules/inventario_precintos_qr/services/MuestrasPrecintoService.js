import { sequelize } from '../../../config/database.js';
import InventarioPrecintoQr from '../InventarioPrecintoQr.js';
import { assertPrecintoDisponible, anyPrecinto, precintoWhere, uuidPrecinto, invalidPrecinto } from '../precintoInput.js';
import { legacyQrEnabled } from './LegacyPrecintosService.js';

export class MuestrasPrecintoService {
  constructor(db = sequelize, model = InventarioPrecintoQr) { this.db = db; this.model = model; }

  async contexto(preofertaId, actor, transaction) {
    if (!uuidPrecinto.test(String(preofertaId))) throw invalidPrecinto('Selecciona una preoferta válida');
    const [rows] = await this.db.query(`SELECT p.id,p.asistente_tecnico_id AS tecnico_id,
      COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id) AS empresa_id,p.estado,p.laboratorio_asignado_id
      FROM cosechas.preofertas p
      JOIN personas.caficultores c ON c.id=p.caficultor_id
      JOIN personas.asistentes_tecnicos t ON t.id=p.asistente_tecnico_id AND t.activo=true
      JOIN personas.empresas_exportadoras e ON e.id=COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)
      WHERE p.id=:id AND t.empresa_id=e.id AND (
        (:rol = 'ASISTENTE_TECNICO' AND t.usuario_id=:uid)
        OR (:rol = 'EMPRESA_EXPORTADORA' AND e.usuario_id=:uid) OR :rol = 'ADMINISTRADOR')
      ${transaction ? 'FOR UPDATE OF p' : ''}`, {
      replacements: { id: preofertaId, uid: actor?.id || null, rol: actor?.rol_principal || '' }, transaction,
    });
    const context = rows[0];
    if (!context) throw invalidPrecinto('La preoferta no está asignada a este técnico o empresa');
    if (context.laboratorio_asignado_id || !['OFERTA_DIRECTA_ASIGNADA','EN_INSPECCION_CAMPO','OFERTA_LIBRE','PENDIENTE_EVALUACION_LAB'].includes(context.estado)) {
      throw invalidPrecinto('La preoferta ya no permite vincular muestras de campo');
    }
    return context;
  }

  validarVinculada(precinto, preofertaId, destino) {
    if (legacyQrEnabled() && precinto?.estado === 'EN_CUSTODIA_TECNICO') {
      assertPrecintoDisponible(precinto, 'MUESTRA');
      return;
    }
    if (!precinto || precinto.tipo_precinto !== 'MUESTRA' || precinto.estado !== 'VINCULADO_A_MUESTRA' ||
      precinto.muestra_preoferta_id !== preofertaId || precinto.inspeccion_muestra_id || (destino && precinto.muestra_destino !== destino)) {
      throw invalidPrecinto('El QR debe ser una muestra preparada para esta preoferta y para el destino indicado');
    }
  }

  async validar(actor, input) {
    const { codigo, preoferta_id } = input;
    const context = await this.contexto(preoferta_id, actor);
    const precinto = await this.model.findOne({ where: { ...precintoWhere(codigo),
      empresa_id: context.empresa_id, asistente_tecnico_id: context.tecnico_id } });
    this.validarVinculada(precinto, preoferta_id);
    return { codigo_suncho_precinto: precinto.codigo_suncho_precinto, tipo_precinto: precinto.tipo_precinto,
      muestra_destino: precinto.muestra_destino, token_qr_externo: precinto.token_qr_externo };
  }

  async preparar(actor, input, transaction) {
    const { preoferta_id, token_qr_muestra_lab, token_qr_muestra_comercial } = input;
    const context = await this.contexto(preoferta_id, actor, transaction);
    const codes = [token_qr_muestra_lab, token_qr_muestra_comercial];
    const selectors = codes.map(precintoWhere);
    const precintos = await this.model.findAll({ where: { ...anyPrecinto(codes),
      empresa_id: context.empresa_id, asistente_tecnico_id: context.tecnico_id },
      order: [['id','ASC']], transaction, lock: transaction.LOCK.UPDATE });
    const ordered = selectors.map(selector => precintos.find(p => Object.entries(selector).every(([key,value]) => p[key] === value)));
    ordered.forEach((p, i) => this.validarVinculada(p, preoferta_id, ['LABORATORIO','COMERCIAL'][i]));
    if (ordered[0].id === ordered[1].id) throw invalidPrecinto('Cada muestra debe tener un precinto diferente');
    const [existing] = await this.db.query('SELECT id FROM cosechas.inspecciones_finca WHERE preoferta_id=:id LIMIT 1',
      { replacements: { id: preoferta_id }, transaction });
    if (existing.length) throw invalidPrecinto('La preoferta ya tiene inspección; sus muestras no se pueden reemplazar');
    return { context, laboratorio: ordered[0], comercial: ordered[1] };
  }

  async vincular(prepared, inspection, transaction) {
    const { context, laboratorio, comercial } = prepared;
    for (const [precinto, destino] of [[laboratorio,'LABORATORIO'],[comercial,'COMERCIAL']]) {
      await precinto.update({ estado: 'VINCULADO_A_MUESTRA', muestra_destino: destino,
        muestra_preoferta_id: context.id, inspeccion_muestra_id: inspection.id }, { transaction });
    }
  }
}
export default new MuestrasPrecintoService();
