import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';

// Cargar rutas y esquemas como lo hace el contenedor del VPS.
process.env.NODE_ENV = 'production';
const { default: router, ofertasExternasService } = await import('../modules/ofertas_productores_externos/OfertasExternasRouter.js');
const { default: requestInput } = await import('../middleware/requestInput.js');
const { default: errorHandler } = await import('../middleware/errorHandler.js');

test('producción admite publicar, reenviar y aceptar invitación sin reto de terceros', async t => {
  const calls = [];
  t.mock.method(ofertasExternasService, 'submit', async payload => calls.push(['publicar', payload]));
  t.mock.method(ofertasExternasService, 'resendConfirmation', async payload => calls.push(['reenviar', payload]));
  t.mock.method(ofertasExternasService, 'accept', async payload => calls.push(['aceptar', payload]));
  const app = express();
  app.use(express.json());
  app.use(requestInput);
  app.use('/api/ofertas-productores-externos', router);
  app.use(errorHandler);
  const offer = { nombres: 'Prueba', apellidos: 'Productor', correo_electronico: 'prueba@example.com',
    telefono_movil: '3001234567', numero_documento: '0123456789', departamento: 'Cauca', municipio: 'Piendamó',
    variedad: 'Castillo', proceso: 'LAVADO', cantidad_sacos: 10, peso_total_kg: 600, precio_kg_cop: 17000,
    condiciones_version: '2026-12-16', acepta_condiciones: true,
    imagenes_almacenamiento: ['YQ==', 'Yg==', 'Yw=='].map(image => 'data:image/png;base64,' + image) };
  const path = '/api/ofertas-productores-externos';
  await request(app).post(path).send(offer).expect(201);
  await request(app).post(path + '/reenviar-confirmacion').send({ correo_electronico: offer.correo_electronico }).expect(200);
  await request(app).post(path + '/invitacion/aceptar').send({ token: 'a'.repeat(64), tipo_documento: 'CC',
    numero_documento: offer.numero_documento, genero: 'Masculino', contrasena: 'Prueba-Larga-1234' }).expect(201);
  assert.deepEqual(calls.map(([action]) => action), ['publicar', 'reenviar', 'aceptar']);
  assert.equal(calls[0][1].acepta_condiciones, true);
  assert.equal(calls[0][1].imagenes_almacenamiento.length, 3);
  await request(app).post(path).send({ ...offer, imagenes_almacenamiento: [] }).expect(422);
  await request(app).post(path + '/reenviar-confirmacion').send({ correo_electronico: 'correo-invalido' }).expect(422);
  assert.equal(calls.length, 3, 'Los campos obligatorios siguen validándose antes del servicio');
});
