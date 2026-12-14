import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, rm, readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import express from 'express';
import request from 'supertest';
import { ImageStorageService, imageDirectory, MAX_IMAGE_BYTES } from '../services/ImageStorageService.js';
import imageStorage from '../services/ImageStorageService.js';
import BaseRepository from '../modules/baseRepository.js';
import { createImageRouter } from '../modules/imagenes/ImageRouter.js';
import errorHandler from '../middleware/errorHandler.js';

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'conexcoffee-images-'));
  t.after(async () => {
    assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
    assert.match(path.basename(directory), /^conexcoffee-images-/);
    await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  });
  return new ImageStorageService(directory);
}
const image = () => sharp({ create: { width: 2400, height: 1800, channels: 3, background: '#73ac55' } }).png().toBuffer();
const dataUrl = buffer => `data:image/png;base64,${buffer.toString('base64')}`;

test('las imágenes se guardan fuera de backend y se convierten a WebP con dimensiones limitadas', async t => {
  assert.equal(path.basename(path.dirname(imageDirectory)), 'uploads');
  const storage = await fixture(t), source = await image();
  const file = await storage.save(source, 'fincas');
  const metadata = await sharp(await readFile(file.filepath)).metadata();
  assert.equal(metadata.format, 'webp'); assert.equal(metadata.width, 1920); assert.equal(metadata.height, 1440);
  assert.ok(file.bytes < source.length);
  assert.match(file.url, /^\/api\/imagenes\/fincas-[0-9a-f-]+\.webp$/);
  assert.equal(metadata.exif, undefined);
});

test('no agranda imágenes pequeñas y conserva transparencia', async t => {
  const storage = await fixture(t);
  const input = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 0.5 } } }).png().toBuffer();
  const file = await storage.save(input);
  const metadata = await sharp(await readFile(file.filepath)).metadata();
  assert.equal(metadata.width, 20); assert.equal(metadata.hasAlpha, true);
});

test('rechaza archivos falsos, SVG, entradas grandes y categorías que intentan salir de la carpeta', async t => {
  const storage = await fixture(t);
  for (const input of [Buffer.from('no es una imagen'), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'), 'data:image/png;base64,***']) {
    await assert.rejects(storage.save(input), error => error.statusCode === 422);
  }
  await assert.rejects(storage.save(Buffer.alloc(MAX_IMAGE_BYTES + 1)), error => error.statusCode === 413);
  await assert.rejects(storage.save(await image(), '../otro'), error => error.statusCode === 422);
  assert.deepEqual(await readdir(storage.directory), []);
});

test('procesa las tres clases de campos, preserva metadatos de evidencia y URLs existentes', async t => {
  const storage = await fixture(t), input = dataUrl(await image());
  const result = await storage.prepare({ foto_portada_url: input, imagen_destacada_url: '/images/existente.jpg',
    fotos_evidencia: [{ tipo: 'cultivo', nombre: 'campo.png', url: input }], observaciones: input },
  { foto_portada_url: {}, imagen_destacada_url: {}, fotos_evidencia: {} });
  assert.equal(result.files.length, 2);
  assert.equal(result.data.imagen_destacada_url, '/images/existente.jpg');
  assert.equal(result.data.fotos_evidencia[0].tipo, 'cultivo');
  assert.match(result.data.fotos_evidencia[0].url, /inspecciones-.*\.webp$/);
  assert.equal(result.data.observaciones, input);
  const before = (await readdir(storage.directory)).length;
  await assert.rejects(storage.prepare({ fotos_evidencia: [{ url: input }, { url: 'blob:temporal' }] }, { fotos_evidencia: {} }));
  assert.equal((await readdir(storage.directory)).length, before, 'Se limpia el archivo de un lote fallido');
});

test('el repositorio guarda URLs y elimina archivos si la escritura de base de datos falla', async t => {
  const storage = await fixture(t);
  t.mock.method(imageStorage, 'prepare', storage.prepare.bind(storage));
  t.mock.method(imageStorage, 'cleanup', storage.cleanup.bind(storage));
  let saved;
  const repository = new BaseRepository({ rawAttributes: { foto_portada_url: {} },
    create: async data => { saved = data; throw new Error('Fallo de persistencia'); } });
  await assert.rejects(repository.create({ foto_portada_url: dataUrl(await image()) }), /Fallo de persistencia/);
  assert.match(saved.foto_portada_url, /\.webp$/);
  assert.deepEqual(await readdir(storage.directory), []);
});

test('la imagen destacada del blog se comprime como archivo y solo se persiste su URL', async t => {
  const storage = await fixture(t);
  t.mock.method(imageStorage, 'prepare', storage.prepare.bind(storage));
  let persisted;
  const repository = new BaseRepository({ rawAttributes: { imagen_destacada_url: {} },
    create: async data => { persisted = data; return data; } });
  const result = await repository.create({ titulo: 'Publicación', imagen_destacada_url: dataUrl(await image()) });
  assert.match(persisted.imagen_destacada_url, /^\/api\/imagenes\/blog-[0-9a-f-]{36}\.webp$/);
  assert.equal(result.imagen_destacada_url.startsWith('data:'), false);
  const filename = path.basename(result.imagen_destacada_url);
  assert.deepEqual(await readdir(storage.directory), [filename]);
  const metadata = await sharp(await readFile(path.join(storage.directory, filename))).metadata();
  assert.equal(metadata.format, 'webp');
  assert.ok(metadata.width <= 1920 && metadata.height <= 1920);
});

test('HTTP admite multipart y JSON; entrega archivos WebP y exige autenticación para subir', async t => {
  const storage = await fixture(t);
  const auth = (req, res, next) => req.headers.authorization === 'test-session' ? next() : res.sendStatus(401);
  const app = express(); app.use(express.json({ limit: '10mb' })); app.use('/api/imagenes', createImageRouter(auth, storage)); app.use(errorHandler);
  const source = await image();
  assert.equal((await request(app).post('/api/imagenes').attach('imagen', source, 'foto.png')).status, 401);
  const upload = await request(app).post('/api/imagenes').set('Authorization', 'test-session').field('tipo', 'blog').attach('imagen', source, 'foto.png');
  assert.equal(upload.status, 201); assert.equal(upload.body.data.filepath, undefined);
  const download = await request(app).get(upload.body.data.url);
  assert.equal(download.status, 200); assert.match(download.headers['content-type'], /image\/webp/);
  const json = await request(app).post('/api/imagenes').set('Authorization', 'test-session').send({ imagen: dataUrl(source), tipo: 'fincas' });
  assert.equal(json.status, 201);
  const invalid = await request(app).post('/api/imagenes').set('Authorization', 'test-session').attach('imagen', Buffer.from('texto'), 'fake.png');
  assert.equal(invalid.status, 422);
  assert.equal((await request(app).get('/api/imagenes/.env')).status, 404);
});
