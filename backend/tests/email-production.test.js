import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import 'dotenv/config';

let scenario = 0;
async function loadHelper(t, overrides) {
  const values = { NODE_ENV: 'production', SMTP_HOST: '', SMTP_PORT: '', SMTP_SECURE: '',
    SMTP_USER: '', SMTP_PASS: '', EMAIL_FROM: '', RESEND: '', ...overrides };
  const original = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  return (await import(`../helpers/EmailHelper.js?scenario=${scenario++}`)).EmailHelper;
}

const message = { to: 'destinatario@example.test', subject: 'Confirma tu correo',
  html: '<a href="https://example.test/confirmar#token-de-prueba">Confirmar</a>' };

test('producción sin proveedor devuelve fallo y nunca simula un envío', async t => {
  const logs = [];
  t.mock.method(console, 'warn', (...args) => logs.push(args.join(' ')));
  t.mock.method(console, 'info', (...args) => logs.push(args.join(' ')));
  t.mock.method(nodemailer, 'createTransport', () => { throw new Error('No debe crear transporte sin credenciales'); });
  const helper = await loadHelper(t, {});
  assert.equal(helper.isConfigured(), false);
  const result = await helper.sendEmail(message);
  assert.equal(result.success, false);
  assert.equal(result.simulated, undefined);
  assert.ok(logs.every(line => !/SIMULACIÓN|destinatario|token-de-prueba/.test(line)));
});

test('producción usa SMTP de Hostinger y entrega el mensaje al transporte real configurado', async t => {
  const sent = [];
  t.mock.method(nodemailer, 'createTransport', options => {
    assert.equal(options.host, 'smtp.hostinger.com');
    assert.equal(options.port, 465);
    assert.equal(options.secure, true);
    assert.deepEqual(options.auth, { user: 'soporte@example.test', pass: 'credencial-de-prueba' });
    return { sendMail: async payload => { sent.push(payload); return { messageId: 'smtp-message', accepted: [message.to] }; } };
  });
  const helper = await loadHelper(t, { SMTP_HOST: 'smtp.hostinger.com', SMTP_USER: 'soporte@example.test',
    SMTP_PASS: 'credencial-de-prueba', SMTP_PORT: '465', SMTP_SECURE: 'true', EMAIL_FROM: 'ConexCoffee <soporte@example.test>' });
  assert.equal(helper.isConfigured(), true);
  const result = await helper.sendEmail(message);
  assert.equal(result.success, true);
  assert.equal(result.simulated, undefined);
  assert.deepEqual(sent, [{ from: 'ConexCoffee <soporte@example.test>', ...message }]);
});

test('un fallo SMTP no pasa a simulación ni registra credenciales o contenido', async t => {
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args.join(' ')));
  t.mock.method(nodemailer, 'createTransport', () => ({ sendMail: async () => {
    throw Object.assign(new Error('credencial-de-prueba y token-de-prueba'), { code: 'EAUTH' });
  } }));
  const helper = await loadHelper(t, { SMTP_USER: 'soporte@example.test', SMTP_PASS: 'credencial-de-prueba' });
  const result = await helper.sendEmail(message);
  assert.equal(result.success, false);
  assert.equal(result.simulated, undefined);
  assert.ok(logs.some(line => line.includes('EAUTH')));
  assert.ok(logs.every(line => !/credencial-de-prueba|token-de-prueba|destinatario/.test(line)));
});

test('la simulación permanece disponible únicamente fuera de producción', async t => {
  t.mock.method(console, 'warn', () => {});
  t.mock.method(nodemailer, 'createTransport', () => { throw new Error('No debe enviar correo en desarrollo'); });
  const helper = await loadHelper(t, { NODE_ENV: 'development' });
  assert.deepEqual(await helper.sendEmail(message), { success: true, simulated: true });
});
