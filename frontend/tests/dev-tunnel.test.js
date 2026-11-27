import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';

const tunnelHost = 'prueba-5173.use2.devtunnels.ms';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = (port, host) => new Promise((resolve, reject) => {
  http.get({ hostname: '127.0.0.1', port, path: '/api/health', headers: { host } }, (response) => {
    let body = '';
    response.setEncoding('utf8');
    response.on('data', (part) => { body += part; });
    response.on('end', () => resolve({ status: response.statusCode, body, headers: response.headers }));
  }).on('error', reject);
});

test('dev y preview aceptan el túnel exacto y reenvían API y cookies al backend local', async () => {
  const originalHost = process.env.DEV_TUNNEL_HOST;
  const originalTarget = process.env.API_PROXY_TARGET;
  const backend = http.createServer((req, res) => {
    assert.equal(req.url, '/api/health');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Set-Cookie', 'token=prueba; HttpOnly; Path=/; SameSite=Lax');
    res.end(JSON.stringify({ estado: 'ACTIVO' }));
  });
  await new Promise((resolve) => backend.listen(0, '127.0.0.1', resolve));
  process.env.DEV_TUNNEL_HOST = tunnelHost;
  process.env.API_PROXY_TARGET = `http://127.0.0.1:${backend.address().port}`;
  try {
    for (const mode of ['dev', 'preview']) {
      const overrides = { root, server: { port: 0, host: '127.0.0.1' },
        preview: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' };
      const server = mode === 'dev' ? await createServer(overrides) : await preview(overrides);
      try {
        if (mode === 'dev') await server.listen();
        const port = server.httpServer.address().port;
        const response = await read(port, tunnelHost);
        assert.equal(response.status, 200, mode);
        assert.equal(JSON.parse(response.body).estado, 'ACTIVO');
        assert.match(response.headers['set-cookie'][0], /HttpOnly/);
        const rejected = await read(port, 'otro-tunel.use2.devtunnels.ms');
        assert.equal(rejected.status, 403, mode);
      } finally {
        if (mode === 'dev') await server.close();
        else await new Promise((resolve) => server.httpServer.close(resolve));
      }
    }
  } finally {
    await new Promise((resolve) => backend.close(resolve));
    if (originalHost === undefined) delete process.env.DEV_TUNNEL_HOST;
    else process.env.DEV_TUNNEL_HOST = originalHost;
    if (originalTarget === undefined) delete process.env.API_PROXY_TARGET;
    else process.env.API_PROXY_TARGET = originalTarget;
  }
});
