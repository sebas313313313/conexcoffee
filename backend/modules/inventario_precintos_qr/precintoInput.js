import { Op } from 'sequelize';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
export const invalidPrecinto = message => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
export const uuidPrecinto = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function precintoWhere(value) {
  let code = typeof value === 'string' ? value.trim() : '';
  if (/^https?:\/\//i.test(code)) {
    try {
      const url = new URL(code);
      const match = url.pathname.match(/^\/trazabilidad\/([0-9a-f-]{36})\/?$/i);
      if (!match) throw invalidPrecinto('El QR no contiene un precinto válido');
      code = match[1];
    } catch { throw invalidPrecinto('El QR no contiene un precinto válido'); }
  }
  if (uuidPrecinto.test(code)) return { token_qr_externo: code.toLowerCase() };
  if (/^PX-[0-9a-f-]{36}$/i.test(code) && uuidPrecinto.test(code.slice(3))) {
    return { codigo_suncho_precinto: `PX-${code.slice(3).toLowerCase()}` };
  }
  throw invalidPrecinto('Escanea el QR externo o indica el serial PX del precinto');
}
export function assertPrecintoDisponible(precinto, tipo) {
  if (!precinto || precinto.estado !== 'EN_CUSTODIA_TECNICO') throw invalidPrecinto('El precinto no está disponible bajo tu custodia');
  // Los registros históricos se migran a SACO; el fallback permite leerlos en pruebas/servicios antiguos.
  if ((precinto.tipo_precinto || 'SACO') !== tipo) throw invalidPrecinto(tipo === 'MUESTRA'
    ? 'Este precinto es para sacos. Utiliza uno de tipo Muestra.'
    : 'Este precinto es para muestras. Utiliza uno de tipo Saco.');
}
export const anyPrecinto = values => ({ [Op.or]: values.map(precintoWhere) });
