import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
const invalid = message => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);

// El factor expresa kg de pergamino necesarios para obtener 70 kg de excelso.
// La estimación nunca reemplaza el peso real de una trilla consolidada.
export function commercialWeight(row) {
  const original = Number(row.peso_pergamino_kg);
  const factor = Number(row.factor_rendimiento);
  const real = row.estado_trilla === 'consolidado';
  const weight = real ? Number(row.excelso_trilla_kg)
    : original > 0 && Number.isFinite(original) && factor >= 70 && factor <= 999.99
      ? original * 70 / factor : null;
  const valid = weight !== null && Number.isFinite(weight) && weight > 0;
  return { cantidad_kg_configurada: valid ? Math.floor((weight + 1e-9) * 100) / 100 : null,
    origen_peso_configuracion: valid ? (real ? 'TRILLA' : 'LABORATORIO') : null };
}
export function validateCommercialInput(input) {
  const price = Number(input.precio_kg_cop), pack = Number(input.empaque_kg);
  if (input.precio_kg_cop == null || input.precio_kg_cop === '' || !Number.isFinite(price) || price <= 0 || price > 999999999999.99
    || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) throw invalid('Indica el precio por kilo en COP con máximo dos decimales');
  if (![25,35,70].includes(pack)) throw invalid('Selecciona empaque de 25, 35 o 70 kg');
  const instructions = String(input.instrucciones_empaque || '').trim();
  if (instructions.length > 300) throw invalid('Las instrucciones de empaque admiten máximo 300 caracteres');
  return { precio_kg_cop: price, empaque_kg: pack, instrucciones_empaque: instructions || null };
}
export function commercialConfiguration(input, trm, weight) {
  const config = validateCommercialInput(input);
  if (!(Number(weight)>0) || !Number.isFinite(Number(weight))) throw invalid('La oferta no tiene un peso válido para configurar su venta');
  const priceUsd = Math.round(config.precio_kg_cop / trm.tasa * 100) / 100;
  if (!(priceUsd >= 0.01 && priceUsd <= 9999.99)) throw invalid('El precio convertido debe estar entre 0,01 y 9.999,99 USD por kilo');
  return { ...config, precio_kg_usd: priceUsd, trm_cop: trm.tasa, fecha_trm: trm.fecha,
    cantidad_kg_configurada: Number(weight) };
}
