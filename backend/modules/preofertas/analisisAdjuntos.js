import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';

const MAX_BYTES = 3 * 1024 * 1024;
export const tiposAnalisis = ['fisico', 'sensorial'];
const formatos = {
  pdf: { mime: 'application/pdf', signature: Buffer.from('%PDF-') },
  jpg: { mime: 'image/jpeg', signature: Buffer.from([0xff, 0xd8, 0xff]) },
  png: { mime: 'image/png', signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
};

export function parseAnalisisAdjuntos(input) {
  if (input === undefined) return [];
  const invalid = () => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
    'Adjunta un archivo PDF, JPG o PNG válido de hasta 3 MB por cada tipo de análisis.', 'analisis_adjuntos', 422);
  if (!input || Array.isArray(input) || typeof input !== 'object' || Object.keys(input).some((key) => !tiposAnalisis.includes(key))) throw invalid();

  return Object.entries(input).map(([tipo, file]) => {
    const { nombre, base64 } = file ?? {};
    if (typeof nombre !== 'string' || nombre.length > 200 || !/^[^/\\\x00-\x1f\x7f]+\.(pdf|jpe?g|png)$/i.test(nombre)
      || typeof base64 !== 'string' || base64.length > Math.ceil(MAX_BYTES / 3) * 4
      || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw invalid();

    const extension = nombre.split('.').at(-1).toLowerCase().replace('jpeg', 'jpg');
    const { mime, signature } = formatos[extension];
    const contenido = Buffer.from(base64, 'base64');
    if (contenido.length > MAX_BYTES || !contenido.subarray(0, signature.length).equals(signature)
      || (extension === 'pdf' && !contenido.subarray(-1024).includes(Buffer.from('%%EOF')))) throw invalid();
    return { tipo, nombre, contenidoTipo: mime, contenido };
  });
}
