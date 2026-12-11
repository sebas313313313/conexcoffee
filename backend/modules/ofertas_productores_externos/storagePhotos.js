import { createHash } from 'node:crypto';
import imageStorage from '../../services/ImageStorageService.js';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';

export async function saveStoragePhotos(images, storage = imageStorage) {
  const invalid = message => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
  if (!Array.isArray(images) || images.length !== 3) throw invalid('Adjunta las 3 imágenes obligatorias del almacenamiento del café');
  const inputs = images.map(value => storage.decode(value));
  const hashes = inputs.map(value => createHash('sha256').update(value).digest('hex'));
  if (new Set(hashes).size !== 3) throw invalid('Selecciona 3 imágenes diferentes del almacenamiento del café');
  const files = [];
  try {
    for (const input of inputs) files.push(await storage.save(input, 'ofertas'));
    return files;
  } catch (error) { await storage.cleanup(files); throw error; }
}
