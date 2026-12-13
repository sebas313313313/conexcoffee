import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
const invalid = message => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,422);

export function normalizeFincaGallery(input, current = {}) {
  const explicit = Object.hasOwn(input,'imagenes');
  const coverProvided = Object.hasOwn(input,'foto_portada_url');
  if (!explicit && !coverProvided) return {};
  let images = explicit ? input.imagenes : [...(current.imagenes || [])];
  if (!Array.isArray(images) || images.length>8 || images.some(url=>typeof url!=='string' || !url.trim())) throw invalid('La galería admite hasta 8 imágenes válidas');
  images=[...images];
  if (!explicit && current.foto_portada_url && !images.includes(current.foto_portada_url)) images.push(current.foto_portada_url);
  let cover = coverProvided ? input.foto_portada_url : current.foto_portada_url;
  if (!explicit && coverProvided) {
    if (cover == null || cover==='') images=images.filter(url=>url!==current.foto_portada_url);
    else if (!images.includes(cover)) images.push(cover);
  }
  if (images.length>8 || new Set(images).size!==images.length) throw invalid('Selecciona hasta 8 imágenes diferentes para la finca');
  if (explicit && cover && !images.includes(cover)) {
    if (coverProvided) throw invalid('La portada debe ser una de las imágenes de la galería');
    cover=null;
  }
  return { imagenes:images, foto_portada_url:images.includes(cover)?cover:images[0] || null };
}
