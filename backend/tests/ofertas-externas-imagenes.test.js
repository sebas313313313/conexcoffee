import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import express from 'express';
import request from 'supertest';
import { ImageStorageService } from '../services/ImageStorageService.js';
import { saveStoragePhotos } from '../modules/ofertas_productores_externos/storagePhotos.js';
import Service from '../modules/ofertas_productores_externos/OfertasExternasService.js';
import router, { submission, ofertasExternasService } from '../modules/ofertas_productores_externos/OfertasExternasRouter.js';
import errorHandler from '../middleware/errorHandler.js';

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'conexcoffee-offer-photos-'));
  t.after(async () => {
    assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
    assert.match(path.basename(directory), /^conexcoffee-offer-photos-/);
    await rm(directory, { recursive: true, force: true });
  });
  const photos = await Promise.all(['red','green','blue'].map(async background => {
    const buffer = await sharp({ create: { width: 100, height: 80, channels: 3, background } }).png().toBuffer();
    return `data:image/png;base64,${buffer.toString('base64')}`;
  }));
  return { storage: new ImageStorageService(directory), photos };
}
const payload = { nombres: 'Prueba', apellidos: 'Productor', correo_electronico: 'prueba@example.com',
  telefono_movil: '3001234567', departamento: 'Cauca', municipio: 'Piendamó', variedad: 'Castillo',
  proceso: 'LAVADO', cantidad_sacos: 10, peso_total_kg: 600, precio_kg_cop: 17000,
  condiciones_version: '2026-11-11', acepta_condiciones: true };

test('la validación pública exige exactamente tres archivos y no admite URLs externas como sustituto', async t => {
  const { photos } = await fixture(t);
  for (const images of [undefined, [], photos.slice(0,1), photos.slice(0,2), [...photos,photos[0]], ['https://example.com/1.jpg',...photos.slice(1)]]) {
    assert.ok(submission.validate({ ...payload, imagenes_almacenamiento: images }).error);
  }
  assert.equal(submission.validate({ ...payload, imagenes_almacenamiento: photos }).error, undefined);
});

test('la solicitud guarda tres WebP vinculados a la oferta y pasa primero por captcha', async t => {
  const { storage, photos } = await fixture(t);
  let saved;
  const events = [];
  const repository = { transaction: work => work('tx'), save: async (data, tx) => { assert.equal(tx,'tx'); saved = data; events.push('save'); } };
  const service = new Service(repository, async () => events.push('email'), async () => events.push('captcha'), storage);
  await service.submit({ ...payload, imagenes_almacenamiento: photos });
  assert.deepEqual(events, ['captcha','save','email']);
  assert.equal(saved.imagenes_almacenamiento.length, 3);
  assert.ok(saved.imagenes_almacenamiento.every(url => /^\/api\/imagenes\/ofertas-.*\.webp$/.test(url)));
  assert.equal((await readdir(storage.directory)).length, 3);
});

test('rechaza fotos repetidas o contenido inválido y limpia un lote parcialmente convertido', async t => {
  const { storage, photos } = await fixture(t);
  await assert.rejects(saveStoragePhotos([photos[0],photos[0],photos[1]],storage), e => e.statusCode === 422);
  await assert.rejects(saveStoragePhotos([photos[0],photos[1],'data:image/png;base64,YWJj'],storage), e => e.statusCode === 422);
  assert.deepEqual(await readdir(storage.directory), []);
});

test('un fallo de persistencia o de correo no deja archivos de una oferta fallida', async t => {
  const { storage, photos } = await fixture(t);
  for (const failing of ['save','email']) {
    const repo = { transaction: work => work({}), save: async () => { if(failing==='save')throw new Error('Fallo de prueba'); } };
    const service = new Service(repo, async () => { if(failing==='email')throw new Error('Fallo de prueba'); }, async () => {}, storage);
    await assert.rejects(service.submit({ ...payload, imagenes_almacenamiento: photos }), /Fallo de prueba/);
    assert.deepEqual(await readdir(storage.directory), []);
  }
});

test('la ruta pública rechaza una oferta sin las tres imágenes sin llegar a guardarla', async t => {
  const { photos } = await fixture(t);
  let called = false;
  t.mock.method(ofertasExternasService,'submit',async data => { called = true; assert.equal(data.imagenes_almacenamiento.length,3); });
  const app = express(); app.use(express.json({limit:'32mb'})); app.use('/api/ofertas-productores-externos',router); app.use(errorHandler);
  const invalid = await request(app).post('/api/ofertas-productores-externos').send({ ...payload, imagenes_almacenamiento: photos.slice(0,2) });
  assert.equal(invalid.status,422); assert.equal(called,false);
  const valid = await request(app).post('/api/ofertas-productores-externos').send({ ...payload, imagenes_almacenamiento: photos });
  assert.equal(valid.status,201); assert.equal(called,true);
  const updated = { ...payload, condiciones_version: '2026-12-16', imagenes_almacenamiento: photos };
  await request(app).post('/api/ofertas-productores-externos').send(updated).expect(422);
  await request(app).post('/api/ofertas-productores-externos').send({ ...updated, numero_documento: '0123456789' }).expect(201);
  const price = { ...updated, numero_documento: '0123456789', precio_carga_cop: updated.precio_kg_cop * 125 + 0.23 };
  await request(app).post('/api/ofertas-productores-externos').send(price).expect(201);
  await request(app).post('/api/ofertas-productores-externos').send({ ...price, precio_kg_cop: price.precio_kg_cop + 1 }).expect(422);
});
