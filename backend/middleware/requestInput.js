import { DomainError } from '../utils/DomainError.js';
import { ERROR_CATALOG } from '../utils/errorCatalog.js';
import { requestFields } from './requestContracts.js';

const invalid = message => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);

// Revisar también los JSON anidados (CVA, galería, web push, etc.). No ejecutar,
// interpolar ni intentar "limpiar" código dentro del texto del usuario.
export function assertSafeInput(value, depth = 0) {
  if (depth > 40) throw invalid('La estructura de los datos es demasiado profunda');
  if (value === null || value === undefined || typeof value !== 'object') return;
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) {
    throw invalid('La estructura de los datos no es válida');
  }
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (forbidden.has(key) || !descriptor || !Object.hasOwn(descriptor, 'value')) {
      throw invalid('La solicitud contiene una clave no permitida');
    }
    assertSafeInput(descriptor.value, depth + 1);
  }
}

export function pickInput(input, allowed) {
  const result = {};
  for (const key of allowed) {
    if (Object.hasOwn(input, key)) {
      const { [key]: value } = input;
      result[key] = value;
    }
  }
  return result;
}

export default function requestInput(req, _res, next) {
  try {
    assertSafeInput(req.query);
    assertSafeInput(req.body);
    if (!/^\/api\//i.test(req.path) || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const allowed = requestFields(req.method, req.path);
    if (!allowed) throw invalid('Esta operación no tiene un contrato de entrada definido');
    const body = req.body ?? {};
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw invalid('El cuerpo de la solicitud debe ser un objeto');
    }
    req.body = pickInput(body, allowed);
    return next();
  } catch (error) { return next(error); }
}
