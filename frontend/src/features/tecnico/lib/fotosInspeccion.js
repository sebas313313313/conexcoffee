import { imageFileDataUrl } from '../../../lib/imageFile.js';

export async function prepararFotoInspeccion(file) {
  return { nombre:file.name, url:await imageFileDataUrl(file) };
}

export function fotosInspeccionPayload(fotos) {
  return Object.entries(fotos).filter(([,foto])=>Boolean(foto))
    .map(([tipo,foto])=>({tipo,nombre:foto.nombre,url:foto.url}));
}
