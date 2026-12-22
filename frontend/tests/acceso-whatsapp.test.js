import test from 'node:test';
import assert from 'node:assert/strict';
import { telefonoWhatsApp, mensajeAccesoProductor, enlaceWhatsApp } from '../src/features/empresa/lib/accesoWhatsApp.js';

test('normaliza celulares colombianos e internacionales sin adivinar teléfonos inválidos', () => {
  assert.equal(telefonoWhatsApp('300 123 4567'), '573001234567');
  assert.equal(telefonoWhatsApp('+57 (300) 123-4567'), '573001234567');
  assert.equal(telefonoWhatsApp('0057 300 1234567'), '573001234567');
  assert.equal(telefonoWhatsApp('+1 202 555 0123'), '12025550123');
  for (const value of ['', null, '123', '3001234567ext5', 'javascript:1234567890', '+00000000', '1234567890123456']) {
    assert.equal(telefonoWhatsApp(value), '');
    assert.throws(() => enlaceWhatsApp(value, 'mensaje'), /número de WhatsApp/);
  }
});

test('el mensaje y WhatsApp conservan exactamente la contraseña asignada y el usuario', () => {
  const contrasena = ' Café & #2026+? ';
  const correo = 'productor+finca@example.test';
  const mensaje = mensajeAccesoProductor({ nombre: 'Ana', empresa: 'Empresa', correo, contrasena, loginUrl: 'https://example.test/login' });
  const url = new URL(enlaceWhatsApp('3001234567', mensaje));
  assert.equal(url.origin, 'https://wa.me');
  assert.equal(url.pathname, '/573001234567');
  assert.equal(url.searchParams.get('text'), mensaje);
  assert.ok(mensaje.includes(`Contraseña: ${contrasena}\n`));
  assert.ok(mensaje.includes(`Usuario (correo): ${correo}`));
  assert.ok(mensaje.includes('https://example.test/login'));
  assert.ok(mensaje.includes('sin cambiar la contraseña'));
});
