import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import Joi from 'joi';
import checkAuth from '../../middleware/checkAuth.js';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import OfertasExternasService from './OfertasExternasService.js';
import { ubicacionesColombia } from './ubicaciones.js';

const isProduction = process.env.NODE_ENV === 'production';
const text = (max) => Joi.string().trim().max(max).required();
const captcha = isProduction
  ? Joi.string().max(2048).required()
  : Joi.string().max(2048).allow('', null).optional();
const token = Joi.string().pattern(/^[a-f0-9]{64}$/).required();
const tokenBody = Joi.object({ token });
const resendBody = Joi.object({ correo_electronico: text(150).lowercase().email({ tlds: { allow: false } }), captcha });
export const submission = Joi.object({
  nombres: text(100), apellidos: text(100),
  correo_electronico: text(150).lowercase().email({ tlds: { allow: false } }),
  telefono_movil: text(20).pattern(/^\+?[0-9 ()-]{7,20}$/),
  numero_documento: Joi.string().trim().max(25).pattern(/^\d+$/).when('condiciones_version', {
    is: '2026-12-16', then: Joi.required(), otherwise: Joi.forbidden(),
  }),
  departamento: text(50), municipio: text(50), variedad: text(100),
  proceso: Joi.string().valid('LAVADO', 'NATURAL', 'HONEY', 'ANAEROBICO', 'DOBLE_FERMENTACION', 'OTRO').required(),
  cantidad_sacos: Joi.number().integer().min(1).max(2147483647).required(),
  peso_total_kg: Joi.number().precision(2).min(0.01).max(99999999.99).required(),
  precio_kg_cop: Joi.number().precision(2).min(0.01).max(999999999999.99).required(),
  precio_carga_cop: Joi.number().precision(2).min(1.25).max(999999999999.99),
  condiciones_version: Joi.string().valid('2026-11-11', '2026-12-16').required(),
  acepta_condiciones: Joi.boolean().valid(true).required(), captcha,
  imagenes_almacenamiento: Joi.array().length(3).items(Joi.string().max(7 * 1024 * 1024)
    .pattern(/^data:image\/(jpeg|png|webp|avif);base64,/i).required()).required(),
}).custom((value, helpers) => {
  if (value.precio_carga_cop !== undefined && Math.round(value.precio_carga_cop * 100 / 125) / 100 !== value.precio_kg_cop) {
    return helpers.error('any.invalid', { precioInconsistente: true });
  }
  return value;
});
const acceptance = Joi.object({
  token, captcha,
  tipo_documento: Joi.string().valid('CC', 'CE', 'NIT', 'PASAPORTE').required(),
  numero_documento: text(25).uppercase().pattern(/^[A-Z0-9-]+$/),
  genero: Joi.string().valid('Masculino', 'Femenino', 'Otro', 'Prefiero no responder').required(),
  contrasena: Joi.string().min(12).max(72, 'utf8').required(),
});
const directAcceptance = Joi.object({
  contrasena: Joi.string().min(8).max(72, 'utf8').required(),
});

function validate(schema, input) {
  const { error, value } = schema.validate(input, { stripUnknown: true });
  if (error) {
    const field = error.details[0].path[0];
    const message = error.details[0].context?.precioInconsistente ? 'El precio por carga debe coincidir con su equivalente por kilogramo.'
      : field === 'imagenes_almacenamiento' ? 'Adjunta las 3 imágenes obligatorias del almacenamiento del café (máximo 5 MB por imagen).'
      : field === 'contrasena' ? 'Usa una contraseña de al menos 8 caracteres y máximo 72 bytes.'
      : field === 'acepta_condiciones' || field === 'condiciones_version' ? 'Acepta las condiciones vigentes para publicar.'
        : `Revisa el campo ${field?.replaceAll('_', ' ') || 'solicitado'}.`;
    throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, field, 422);
  }
  return value;
}

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof DomainError) return next(error);
    const databaseError = error.original;
    console.error('Error en ofertas de productores externos.', {
      codigo: databaseError?.code || error.name,
      // Identifica columnas faltantes sin registrar SQL, parámetros ni datos del productor.
      ...(databaseError?.code === '42703' ? { detalle: databaseError.message } : {}),
    });
    return next(new DomainError(ERROR_CATALOG.INTERNAL_ERROR.code,
      'No se pudo procesar la solicitud.', null, 500));
  }
};
const reply = (res, data, status = 200, meta = null) => res.status(status).json({ status: 'success', data, meta, error: null });

export const ofertasExternasService = new OfertasExternasService();
const router = Router();
const publicLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  handler: (_req, _res, next) => next(new DomainError(ERROR_CATALOG.RATE_LIMIT_EXCEEDED.code,
    'Demasiados intentos. Vuelve a intentarlo en unos minutos.', null, 429)) });
const companyOnly = [checkAuth, (req, _res, next) => {
  if (req.userRole === 'EMPRESA_EXPORTADORA') return next();
  return next(new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code,
    'Esta acción está disponible para empresas exportadoras.', null, 403));
}];

router.post('/', publicLimiter, handle(async (req, res) => {
  await ofertasExternasService.submit(validate(submission, req.body), req.ip);
  reply(res, null, 201);
}));
router.get('/ubicaciones', publicLimiter, handle(async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  reply(res, ubicacionesColombia);
}));
router.post('/confirmar', publicLimiter, handle(async (req, res) => {
  const { token: value } = validate(tokenBody, req.body);
  reply(res, await ofertasExternasService.confirm(value));
}));
const resendLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false,
  handler: (_req, _res, next) => next(new DomainError(ERROR_CATALOG.RATE_LIMIT_EXCEEDED.code,
    'Espera unos minutos antes de solicitar otro correo de confirmación.', null, 429)) });
router.post('/reenviar-confirmacion', publicLimiter, resendLimiter, handle(async (req, res) => {
  await ofertasExternasService.resendConfirmation(validate(resendBody, req.body), req.ip);
  reply(res, { mensaje: 'Si el correo tiene una oferta pendiente de confirmación, recibirás un enlace nuevo. Revisa tu bandeja de entrada y correo no deseado. Si acabas de solicitarlo, espera al menos un minuto.' });
}));
router.post('/invitacion', publicLimiter, handle(async (req, res) => {
  const { token: value } = validate(tokenBody, req.body);
  res.set('Cache-Control', 'no-store');
  reply(res, await ofertasExternasService.preview(value));
}));
router.post('/invitacion/aceptar', publicLimiter, handle(async (req, res) => {
  await ofertasExternasService.accept(validate(acceptance, req.body), req.ip);
  reply(res, null, 201);
}));
router.get('/', ...companyOnly, handle(async (req, res) => {
  const { page } = validate(Joi.object({ page: Joi.number().integer().min(1).max(1000000).default(1) }), req.query);
  const result = await ofertasExternasService.list(req.userId, page);
  res.set('Cache-Control', 'no-store');
  reply(res, result.data, 200, result.meta);
}));
router.get('/liberadas', ...companyOnly, handle(async (req, res) => {
  const { page } = validate(Joi.object({ page: Joi.number().integer().min(1).max(1000000).default(1) }), req.query);
  const result = await ofertasExternasService.listLiberadas(req.userId, page);
  res.set('Cache-Control', 'no-store');
  reply(res, result.data, 200, result.meta);
}));
router.post('/liberadas/:id/liberar', ...companyOnly, handle(async (req, res) => {
  const { id } = validate(Joi.object({ id: Joi.string().uuid().required() }), req.params);
  reply(res, await ofertasExternasService.liberarPreoferta(req.userId, id));
}));
router.post('/liberadas/:id/aceptar', ...companyOnly, handle(async (req, res) => {
  const { id } = validate(Joi.object({ id: Joi.string().uuid().required() }), req.params);
  reply(res, await ofertasExternasService.aceptarLiberada(req.userId, id));
}));
router.post('/:id/invitar', ...companyOnly, handle(async (req, res) => {
  const { id } = validate(Joi.object({ id: Joi.string().uuid().required() }), req.params);
  reply(res, await ofertasExternasService.invite(req.userId, id), 201);
}));
router.post('/:id/preparar-aceptacion', ...companyOnly, handle(async (req, res) => {
  const { id } = validate(Joi.object({ id: Joi.string().uuid().required() }), req.params);
  res.set('Cache-Control', 'no-store');
  reply(res, await ofertasExternasService.prepareDirectAcceptance(req.userId, id));
}));
router.post('/:id/aceptar', ...companyOnly, handle(async (req, res) => {
  const { id } = validate(Joi.object({ id: Joi.string().uuid().required() }), req.params);
  const body = validate(directAcceptance, req.body);
  res.set('Cache-Control', 'no-store');
  reply(res, await ofertasExternasService.acceptDirect(req.userId, id, body), 201);
}));

export default router;
