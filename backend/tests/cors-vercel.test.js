import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { sessionCookieOptions } from '../config/sessionCookie.js';

import express from 'express';
import cors from 'cors';
import { createCorsOptions } from '../config/cors.js';
const app = express();
app.use(cors(createCorsOptions({ NODE_ENV: 'production' })));
app.get('/api/health', (_req, res) => res.json({ status: 'success' }));
app.use((error, _req, res, _next) => res.status(403).json({ error: error.message }));
const origin = 'https://conexcoffee-alpha.vercel.app';

test('producción permite Vercel con credenciales y responde al preflight de login', async () => {
  const health = await request(app).get('/api/health').set('Origin', origin).expect(200);
  assert.equal(health.headers['access-control-allow-origin'], origin);
  assert.equal(health.headers['access-control-allow-credentials'], 'true');
  const preflight = await request(app).options('/api/usuarios-sistema/login')
    .set('Origin', origin).set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'Content-Type,X-Requested-With').expect(200);
  assert.equal(preflight.headers['access-control-allow-origin'], origin);
  assert.equal(preflight.headers['access-control-allow-credentials'], 'true');
  assert.match(preflight.headers['access-control-allow-methods'], /POST/);
  assert.match(preflight.headers['access-control-allow-headers'], /X-Requested-With/);
});

test('no autoriza otros despliegues de Vercel ni dominios con sufijos parecidos', async t => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
  for (const denied of ['https://otro-proyecto.vercel.app', origin + '.example.test']) {
    const response = await request(app).get('/api/health').set('Origin', denied);
    assert.equal(response.headers['access-control-allow-origin'], undefined);
    assert.notEqual(response.status, 200);
  }
});

test('las cookies conservan lax por defecto y none siempre exige Secure y HttpOnly', () => {
  assert.deepEqual(sessionCookieOptions({ NODE_ENV: 'development' }), {
    httpOnly: true, sameSite: 'lax', secure: false, path: '/',
  });
  assert.equal(sessionCookieOptions({ NODE_ENV: 'production' }).secure, true);
  for (const NODE_ENV of ['production', 'development']) {
    assert.deepEqual(sessionCookieOptions({ NODE_ENV, COOKIE_SAME_SITE: 'None' }), {
      httpOnly: true, sameSite: 'none', secure: true, path: '/',
    });
  }
  assert.throws(() => sessionCookieOptions({ COOKIE_SAME_SITE: 'incorrecto' }), /COOKIE_SAME_SITE/);
});

test('se conservan los dominios configurables, túneles y solicitudes locales', async () => {
  const options = createCorsOptions({ NODE_ENV: 'production', FRONTEND_URL: 'https://web.example.test/',
    EXTRA_ALLOWED_ORIGINS: 'https://tunnel.example.test, https://otra-web.example.test' });
  for (const allowed of [origin, 'https://web.example.test', 'https://tunnel.example.test', 'https://otra-web.example.test',
    'http://localhost:5173', undefined]) {
    const result = await new Promise((resolve, reject) => options.origin(allowed, (error, value) => error ? reject(error) : resolve(value)));
    assert.equal(result, true);
  }
});

test('login y logout usan la misma política de cookie entre dominios', async () => {
  const previous = { NODE_ENV: process.env.NODE_ENV, COOKIE_SAME_SITE: process.env.COOKIE_SAME_SITE };
  try {
    process.env.NODE_ENV = 'production';
    process.env.COOKIE_SAME_SITE = 'none';
    const { default: Controller } = await import('../modules/usuarios_sistema/controller/UsuarioSistemaController.js');
    const controller = new Controller({ login: async () => ({ token: 'sesion-de-prueba' }) });
    const authApp = express();
    authApp.use(express.json());
    authApp.post('/login', controller.login);
    authApp.post('/logout', controller.logout);
    const login = await request(authApp).post('/login').send({ correo_electronico: 'prueba@example.test', contrasena: 'prueba' }).expect(200);
    const logout = await request(authApp).post('/logout').expect(200);
    for (const response of [login, logout]) {
      const cookie = response.headers['set-cookie'][0];
      assert.match(cookie, /SameSite=None/);
      assert.match(cookie, /Secure/);
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /Path=\//);
    }
    assert.match(logout.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
