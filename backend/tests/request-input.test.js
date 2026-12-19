import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';
import requestInput, { assertSafeInput, pickInput } from '../middleware/requestInput.js';
import { requestFields } from '../middleware/requestContracts.js';
import errorHandler from '../middleware/errorHandler.js';
import FincaService from '../modules/fincas/services/FincaService.js';
import CaficultorService from '../modules/caficultores/services/CaficultorService.js';
import { validateInspectionConditions } from '../modules/inspecciones_finca/condiciones.js';

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestInput);
// Simula el límite del controlador: nunca debe recibir campos internos extras.
app.use((req, res) => res.json(req.body));
app.use(errorHandler);

test('las rutas de escritura montadas y sus alias tienen contrato de entrada', () => {
  const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
  const imports = new Map();
  for (const match of index.matchAll(/import\s+([^;'\n]+?)\s+from\s+'([^']+)'/g)) {
    for (const name of match[1].replace(/[{}\s]/g, '').split(',')) imports.set(name, match[2]);
  }
  let count = 0;
  for (const mount of index.matchAll(/app\.use\('(\/api\/[^']+)',\s*(\w+)\)/g)) {
    const file = imports.get(mount[2]);
    assert.ok(file, mount[2]);
    const source = readFileSync(new URL(`../${file.replace(/^\.\//, '')}`, import.meta.url), 'utf8');
    for (const route of source.matchAll(/router\.(post|put|patch|delete)\(\s*['"]([^'"]+)['"]/gi)) {
      const method = route[1].toUpperCase();
      const path = `${mount[1]}${route[2]}`.replace(/:[^/]+/g, 'example');
      assert.ok(Array.isArray(requestFields(method, path)), `${method} ${path}`);
      count++;
    }
  }
  assert.ok(count >= 130, `Se revisaron ${count} rutas`);
});

test('descarta asignación masiva de hashes, saldo, IDs y auditoría en HTTP', async () => {
  const result = await request(app).post('/api/caficultores').send({
    nombres: 'María', id: 'ajeno', hash_contrasena: 'hash-del-cliente',
    billetera_saldo_cop: 999999, fecha_registro: '2000-01-01', rol_principal: 'ADMINISTRADOR',
  }).expect(200);
  assert.deepEqual(result.body, { nombres: 'María' });
  const preoffer = await request(app).put('/api/preofertas/id').send({
    cantidad_kg: 200, estado: 'OFERTA_PUBLICADA', asistente_tecnico_id: 'at',
    laboratorio_asignado_id: 'lab', codigo_preoferta: 'falso', fecha_decision: '2026-01-01',
  }).expect(200);
  assert.deepEqual(preoffer.body, { cantidad_kg: 200 });
  const assign = await request(app).patch('/api/preofertas/id/asignar-tecnico')
    .send({ asistente_tecnico_id: 'at', estado: 'OFERTA_PUBLICADA', laboratorio_id: 'lab' }).expect(200);
  assert.deepEqual(assign.body, { asistente_tecnico_id: 'at' });
});

test('conserva false, cero, null, galería y detalles anidados reales', async () => {
  const finca = { nombre_finca: 'El café', imagenes: ['/api/imagenes/fincas-photo.webp'],
    foto_portada_url: null, latitud: 0, certificaciones: { organico: false } };
  assert.deepEqual((await request(app).put('/api/fincas/id').send(finca).expect(200)).body, finca);
  const result = { puntuacion_catador: 0, conclusion_catador: null,
    detalle_evaluacion: { grupos: [{ numero: 1, fases: { intensidad: 5 } }] } };
  assert.deepEqual((await request(app).post('/api/sesiones-catacion/id/muestras/muestra/resultado').send(result).expect(200)).body, result);
  const inspection = { empaque_bolsa_hermetica: false, humedad_pergamino_porcentaje: 10.5 };
  assert.deepEqual((await request(app).post('/api/inspecciones-campo').send(inspection).expect(200)).body, inspection);
});

test('rechaza contaminación de prototipos antes del controlador, incluso en JSON anidado', async () => {
  for (const key of ['__proto__', 'prototype', 'constructor']) {
    const json = `{"detalle_evaluacion":{"grupos":[{"${key}":{"polluted":true}}]}}`;
    await request(app).post('/api/sesiones-catacion/id/resultado')
      .set('Content-Type', 'application/json').send(json).expect(422);
  }
  assert.equal({}.polluted, undefined);
  assert.throws(() => assertSafeInput(Object.create({ nombres: 'heredado' })), error => error.statusCode === 422);
  assert.throws(() => assertSafeInput({ get field() { throw new Error('No ejecutar'); } }), error => error.statusCode === 422);
  let deep = {}; for (let i = 0; i < 42; i++) deep = { nested: deep };
  assert.throws(() => assertSafeInput(deep), error => error.statusCode === 422);
  assert.deepEqual(pickInput(Object.create({ nombres: 'heredado' }), ['nombres']), {});
});

test('exige contrato para nuevas operaciones y preserva el webhook firmado', async () => {
  await request(app).post('/api/operacion-nueva').send({ a: 1 }).expect(422);
  const webhook = { orderNumber: 'PW-001', amountCOP: 200, status: 'APPROVED', externalTransactionId: 'tx', signature: 'firma-del-proveedor' };
  assert.deepEqual((await request(app).post('/api/payments-way/webhook/paymentsway').send(webhook).expect(200)).body, webhook);
  const subscription = { endpoint: 'https://push.example.test', keys: { p256dh: 'key', auth: 'auth' } };
  assert.deepEqual((await request(app).post('/api/web-push/subscription').send({ subscription, usuario_id: 'ajeno' }).expect(200)).body, { subscription });
});

test('la empresa solo puede enviar la contraseña al vincular una oferta externa', async () => {
  const prefix = '/api/ofertas-productores-externos/example';
  const fields = { numero_documento: '123456789', tipo_documento: 'CE', empresa_id: 'otra', contrasena: 'Prueba12345' };
  assert.deepEqual((await request(app).post(`${prefix}/preparar-aceptacion`).send(fields).expect(200)).body, {});
  assert.deepEqual((await request(app).post(`${prefix}/aceptar`).send(fields).expect(200)).body, { contrasena: fields.contrasena });
});

test('el registro de una finca admite el documento adjunto y descarta las columnas internas', async () => {
  const certificacion_pdf = { nombre: 'Certificado.pdf', base64: 'YWJj' };
  const result = await request(app).post('/api/fincas')
    .send({ certificacion_pdf, certificacion_pdf_nombre: 'Otro.pdf', certificacion_pdf_bytes: 'otro', historia_familiar: 'Una finca familiar' }).expect(200);
  assert.deepEqual(result.body, { certificacion_pdf, historia_familiar: 'Una finca familiar' });
});

test('el registro de preofertas admite adjuntos y descripción junto al precio editable', async () => {
  const datos = { analisis_adjuntos: { fisico: { nombre: 'Analisis.pdf', base64: 'YWJj' } },
    descripcion_proceso: 'Proceso lavado.', precio_esperado_cop: 2450000 };
  const result = await request(app).post('/api/preofertas')
    .send({ ...datos, contenido: 'ignorado', propietario_id: 'ajeno' }).expect(200);
  assert.deepEqual(result.body, datos);
});

test('normalizadores de servicio tampoco copian campos internos inesperados', () => {
  const finca = new FincaService({}).normalize({ nombre_finca: 'La finca', id: 'ajeno', fecha_creacion: 'inventada', saldo: 100 });
  assert.equal(finca.nombre_finca, 'La finca');
  assert.equal(finca.id, undefined);
  assert.equal(finca.fecha_creacion, undefined);
  assert.equal(finca.saldo, undefined);
  const producer = new CaficultorService({}).normalizePayload({ nombres: 'María', billetera_saldo_cop: 100 });
  assert.equal(producer.billetera_saldo_cop, undefined);
  const inspection = validateInspectionConditions({ estibas_madera_presentes: true,
    lugar_limpio_ventilado: true, empaque_bolsa_hermetica: false,
    observaciones_tecnicas: 'Cambiar empaque', id: 'ajeno', fecha_creacion: 'inventada' });
  assert.equal(inspection.resultado_inspeccion, 'SUBSANABLE');
  assert.equal(inspection.id, undefined);
  assert.equal(inspection.fecha_creacion, undefined);
});
