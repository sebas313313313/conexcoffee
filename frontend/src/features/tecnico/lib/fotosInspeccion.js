import { imageFileDataUrl } from '../../../lib/imageFile.js';

export const fotosRequeridas = [
  ['finca', 'Finca'],
  ['productor', 'Productor'],
  ['almacenamiento', 'Almacenamiento'],
  ['cultivo', 'Cultivo'],
  ['beneficiadero', 'Beneficiadero'],
  ['secado', 'Secado'],
  ['oferta', 'Oferta'],
  ['muestras', 'Muestras'],
];

export const maximoTotalFotos = 20 * 1024 * 1024;

export async function prepararFotoInspeccion(file) {
  return { nombre: file.name, url: await imageFileDataUrl(file), bytes: file.size };
}

export function fotosInspeccionPayload(fotos) {
  return Object.entries(fotos).filter(([,foto])=>Boolean(foto))
    .map(([tipo,foto])=>({tipo,nombre:foto.nombre,url:foto.url}));
}
