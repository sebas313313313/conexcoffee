import { randomUUID } from 'node:crypto';
import { sequelize } from '../../../config/database.js';
import SacoCafe from '../../sacos_cafe/SacoCafe.js';
import muestras from './MuestrasPrecintoService.js';
import { invalidPrecinto } from '../precintoInput.js';

export function validarPesos(pesos) {
  if (!Array.isArray(pesos) || !pesos.length || pesos.length > 500 || pesos.some(p =>
    typeof p !== 'number' || !Number.isFinite(p) || p <= 0 || p > 999.99 || Math.abs(p * 100 - Math.round(p * 100)) > 0.000001)) {
    throw invalidPrecinto('Registra entre 1 y 500 sacos con pesos individuales de 0,01 a 999,99 kg y máximo dos decimales');
  }
  return pesos;
}

export async function prepararQrPreoferta(actor, { preoferta_id, pesos_sacos_kg }) {
  const pesos = validarPesos(pesos_sacos_kg);
  const base = (process.env.FRONTEND_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173')).replace(/\/$/, '');
  if (!/^https?:\/\//.test(base)) throw invalidPrecinto('Configura FRONTEND_URL para imprimir los QR');
  return sequelize.transaction(async transaction => {
    const context = await muestras.contexto(preoferta_id, actor, transaction);
    const model = this.repository.model;
    const [vigentes] = await sequelize.query(`SELECT s.id FROM logistica.sacos_cafe s
      JOIN logistica.inventario_precintos_qr q ON q.id=s.precinto_id
      WHERE s.preoferta_id=:id AND q.codigo_lote_fabricacion LIKE 'PRE-%' AND q.estado='VINCULADO_A_SACO'`,
      { replacements: { id: preoferta_id }, transaction });
    const existentes = await SacoCafe.findAll({ where: { id: vigentes.map(s => s.id), preoferta_id }, order: [['numero_saco_consecutivo', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
    if (existentes.some(s => s.estado_saco !== 'SELLADO_EN_FINCA')) throw invalidPrecinto('Los sacos ya salieron de finca; no se puede cambiar su preparación');
    const actuales = await model.findAll({ where: { muestra_preoferta_id: preoferta_id, estado: 'VINCULADO_A_MUESTRA' }, transaction, lock: transaction.LOCK.UPDATE });
    if (actuales.some(q => q.inspeccion_muestra_id)) throw invalidPrecinto('La inspección ya fue registrada; corrige los pesos desde cada saco');
    const crear = (tipo, destino) => {
      const token = randomUUID();
      return model.create({ empresa_id: context.empresa_id, asistente_tecnico_id: context.tecnico_id,
        codigo_lote_fabricacion: `PRE-${preoferta_id}`, codigo_suncho_precinto: `PX-${randomUUID()}`,
        token_qr_externo: token, token_qr_interno: randomUUID(), url_publica_trazabilidad: `${base}/trazabilidad/${token}`,
        tipo_precinto: tipo, estado: tipo === 'MUESTRA' ? 'VINCULADO_A_MUESTRA' : 'VINCULADO_A_SACO',
        muestra_destino: destino || null, muestra_preoferta_id: destino ? preoferta_id : null,
        fecha_entrega_tecnico: new Date() }, { transaction });
    };
    for (const destino of ['LABORATORIO', 'COMERCIAL']) {
      if (!actuales.some(q => q.muestra_destino === destino)) await crear('MUESTRA', destino);
    }
    // Conserva los QR existentes al corregir; solamente retira los sacos sobrantes.
    for (let i = 0; i < pesos.length; i++) {
      if (existentes[i]) await existentes[i].update({ peso_neto_kg: pesos[i] }, { transaction });
      else {
        const qr = await crear('SACO');
        await SacoCafe.create({ preoferta_id, precinto_id: qr.id, asistente_tecnico_vinculo_id: context.tecnico_id,
          numero_saco_consecutivo: Number(await SacoCafe.max('numero_saco_consecutivo', { where: { preoferta_id }, transaction }) || 0) + 1, peso_neto_kg: pesos[i], estado_saco: 'SELLADO_EN_FINCA' }, { transaction });
      }
    }
    for (const saco of existentes.slice(pesos.length)) {
      await saco.destroy({ transaction });
      await model.destroy({ where: { id: saco.precinto_id }, transaction });
    }
    return { cantidad: pesos.length + 2, sacos: pesos.length, muestras: 2, preoferta_id };
  });
}
