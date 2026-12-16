import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';

const invalid = (message) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
const percentages = [18, 17, 16, 15, 14].map((malla) => `malla_${malla}_porcentaje`).concat('menor_malla_14_porcentaje');
const detailFields = ['peso_total', 'almendra', 'almendra_sana', 'negro', 'cardenillo', 'vinagre',
  'reposado', 'ambar', 'segundo_grupo_g', ...[0, 12, 13, 14, 15, 16, 17, 18].map((malla) => `malla_${malla}_g`)];

/** Conserva las mediciones de las tres fases, sin aceptar campos ajenos al análisis. */
export function physicalDetails(input = {}) {
  const payload = {};
  let total = 0;
  for (const field of percentages) {
    if (input[field] === undefined) continue;
    const value = Number(input[field]);
    if (input[field] === null || input[field] === '' || !Number.isFinite(value) || value < 0 || value > 100) {
      throw invalid('Los porcentajes de las mallas deben estar entre 0 y 100');
    }
    payload[field] = value;
    total += value;
  }
  if (total > 100.05) throw invalid('La suma de porcentajes de las mallas no puede superar el 100 %');
  const detail = input.detalleAnalisisFisico ?? input.detalle_analisis_fisico;
  if (detail !== undefined) {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) throw invalid('El detalle del análisis físico debe ser un objeto');
    const values = {};
    if (detail.base_granulometria !== undefined) {
      if (detail.base_granulometria !== 'ALMENDRA_SANA') throw invalid('La base de la granulometría debe ser la almendra sana');
      values.base_granulometria='ALMENDRA_SANA';
    }
    for (const field of detailFields) {
      if (detail[field] === undefined || detail[field] === '' || detail[field] === null) continue;
      const value = Number(detail[field]);
      if (!Number.isFinite(value) || value < 0) throw invalid('Los pesos del análisis físico deben ser números positivos o cero');
      values[field] = value;
    }
    if (values.almendra_sana != null && values.almendra != null && values.almendra_sana > values.almendra) {
      throw invalid('La almendra sana no puede superar el peso de la almendra');
    }
    if (values.peso_total != null && values.peso_total < Number(input.peso_muestra_analizada_gramos)) {
      throw invalid('El peso para analizar no puede superar el peso total de la muestra');
    }
    const distributed = [0, 12, 13, 14, 15, 16, 17, 18].reduce((sum, malla) => sum + (values[`malla_${malla}_g`] || 0), 0);
    if (values.base_granulometria && !(values.almendra_sana>0)) throw invalid('Registra un peso de almendra sana mayor a cero para la granulometría');
    const base=values.almendra_sana??Number(input.peso_muestra_analizada_gramos);
    if (Number.isFinite(base) && distributed > base + 0.04) {
      throw invalid(values.almendra_sana!=null?'El peso distribuido en las mallas no puede superar el peso de almendra sana':'El peso distribuido en las mallas no puede superar el peso analizado');
    }
    payload.detalle_analisis_fisico = values;
  }
  return payload;
}
