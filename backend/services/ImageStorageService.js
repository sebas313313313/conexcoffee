import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { DomainError } from '../utils/DomainError.js';
import { ERROR_CATALOG } from '../utils/errorCatalog.js';

const backendRoot = fileURLToPath(new URL('..', import.meta.url));
export const imageDirectory = path.resolve(backendRoot, '../uploads/imagenes');
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const invalid = (message, status = 422) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, status);
const policies = { foto_portada_url: 'fincas', imagenes: 'fincas', imagen_destacada_url: 'blog', fotos_evidencia: 'inspecciones' };

export class ImageStorageService {
  constructor(directory = imageDirectory) { this.directory = directory; }

  decode(value) {
    if (Buffer.isBuffer(value)) return value;
    if (typeof value !== 'string' || !/^data:image\/(jpeg|png|webp|avif);base64,/i.test(value)) throw invalid('Envía una imagen JPG, PNG, WebP o AVIF válida');
    const encoded = value.slice(value.indexOf(',') + 1);
    if (encoded.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) throw invalid('La imagen supera el máximo de 5 MB', 413);
    if (!encoded || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw invalid('El contenido base64 de la imagen no es válido');
    return Buffer.from(encoded, 'base64');
  }

  async save(value, category = 'general') {
    if (!['general','fincas','inspecciones','blog','ofertas'].includes(category)) throw invalid('Categoría de imagen inválida');
    const input = this.decode(value);
    if (!input.length || input.length > MAX_IMAGE_BYTES) throw invalid('La imagen está vacía o supera el máximo de 5 MB', 413);
    let result;
    try {
      const image = sharp(input, { limitInputPixels: 32_000_000, failOn: 'warning' });
      const metadata = await image.metadata();
      if (!['jpeg','png','webp','avif','heif'].includes(metadata.format) || (metadata.pages || 1) > 1) throw invalid('Solo se aceptan imágenes estáticas JPG, PNG, WebP o AVIF');
      result = await image.autoOrient().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80, effort: 4 }).toBuffer({ resolveWithObject: true });
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw invalid('No se pudo leer la imagen; revisa que el archivo sea válido y no supere 32 megapíxeles');
    }
    const filename = `${category}-${randomUUID()}.webp`;
    await mkdir(this.directory, { recursive: true });
    const filepath = path.join(this.directory, filename);
    await writeFile(filepath, result.data, { flag: 'wx' });
    return { url: `/api/imagenes/${filename}`, filepath, filename, bytes: result.info.size,
      original_bytes: input.length, width: result.info.width, height: result.info.height, format: 'webp' };
  }

  async cleanup(files) {
    await Promise.all(files.map(async file => {
      if (path.dirname(file.filepath) !== this.directory) return;
      await unlink(file.filepath).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }));
  }

  async prepare(data, attributes = {}) {
    const output = { ...data }, files = [];
    let total = 0;
    const converted = new Map();
    const convert = async (value, category) => {
      if (value == null || value === '') return value;
      if (typeof value !== 'string') throw invalid('El campo de imagen debe contener un archivo base64 o una URL');
      if (/^blob:/i.test(value)) throw invalid('La imagen solo existe en el navegador. Envía el archivo para guardarlo');
      if (!value.startsWith('data:')) {
        if (!/^https?:\/\//i.test(value) && !/^\/(?!\/)/.test(value)) throw invalid('La referencia de imagen debe ser una URL HTTP(S) o una ruta pública');
        return value;
      }
      const cacheKey=`${category}:${value}`;
      if (converted.has(cacheKey)) return converted.get(cacheKey);
      const input = this.decode(value); total += input.length;
      if (files.length >= 8 || total > 20 * 1024 * 1024) throw invalid('Envía como máximo 8 imágenes y 20 MB por registro', 413);
      const file = await this.save(input, category); files.push(file); converted.set(cacheKey,file.url); return file.url;
    };
    try {
      for (const [field, category] of Object.entries(policies)) {
        if (!Object.hasOwn(attributes, field) || !Object.hasOwn(data, field)) continue;
        if (field === 'imagenes') {
          if (!Array.isArray(data[field]) || data[field].length>8 || data[field].some(photo=>typeof photo!=='string')) throw invalid('Envía una galería de máximo 8 imágenes');
          output[field]=[];
          for (const photo of data[field]) output[field].push(await convert(photo,category));
        }
        else if (field !== 'fotos_evidencia') output[field] = await convert(data[field], category);
        else {
          if (!Array.isArray(data[field]) || data[field].length > 8) throw invalid('Envía un arreglo de máximo 8 fotos de evidencia');
          output[field] = [];
          for (const photo of data[field]) {
            if (typeof photo === 'string') output[field].push(await convert(photo, category));
            else if (photo && typeof photo === 'object' && !Array.isArray(photo)) output[field].push({ ...photo, url: await convert(photo.url, category) });
            else throw invalid('La evidencia debe contener una imagen válida');
          }
        }
      }
      return { data: output, files };
    } catch (error) { await this.cleanup(files); throw error; }
  }
}

export default new ImageStorageService();
