export function telefonoWhatsApp(value) {
  const raw = String(value ?? '').trim();
  if (!/^\+?[\d\s().-]+$/.test(raw)) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!raw.startsWith('+') && digits.length === 10 && digits.startsWith('3')) digits = `57${digits}`;
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : '';
}

export function mensajeAccesoProductor({ nombre, empresa, correo, contrasena, loginUrl }) {
  return [
    `Hola ${nombre}, somos ${empresa}. Ya creamos tu cuenta de productor en ConexCoffee.`,
    '',
    `Ingresa aquí: ${loginUrl}`,
    `Usuario (correo): ${correo}`,
    `Contraseña: ${contrasena}`,
    '',
    'Puedes entrar con estos datos sin cambiar la contraseña. Si necesitas ayuda, escríbenos por este chat.',
  ].join('\n');
}

export function enlaceWhatsApp(telefono, mensaje) {
  const numero = telefonoWhatsApp(telefono);
  if (!numero) throw new Error('Revisa el número de WhatsApp e incluye el código del país. Para Colombia puedes escribir los 10 dígitos del celular.');
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}
