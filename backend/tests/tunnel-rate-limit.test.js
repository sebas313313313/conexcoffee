import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { sensitiveLimiter } from '../middleware/rateLimiter.js';

test('las pruebas en desarrollo no bloquean login; producción mantiene el límite', async () => {
  const originalMode = process.env.NODE_ENV;
  const originalDisable = process.env.DISABLE_RATE_LIMIT;
  const app = express();
  app.set('trust proxy', 1);
  app.post('/login', sensitiveLimiter, (_req, res) => res.sendStatus(200));
  try {
    delete process.env.DISABLE_RATE_LIMIT;
    process.env.NODE_ENV = 'development';
    for (let i = 0; i < 25; i++) {
      const response = await request(app).post('/login').set('X-Forwarded-For', '198.51.100.1');
      assert.equal(response.status, 200);
    }
    process.env.NODE_ENV = 'production';
    for (let i = 0; i < 20; i++) {
      const response = await request(app).post('/login').set('X-Forwarded-For', '198.51.100.2');
      assert.equal(response.status, 200);
    }
    const blocked = await request(app).post('/login').set('X-Forwarded-For', '198.51.100.2');
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers['retry-after']);
  } finally {
    if (originalMode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalMode;
    if (originalDisable === undefined) delete process.env.DISABLE_RATE_LIMIT;
    else process.env.DISABLE_RATE_LIMIT = originalDisable;
  }
});
