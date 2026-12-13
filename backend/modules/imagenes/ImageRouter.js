import { Router, static as serveStatic } from 'express';
import multer from 'multer';
import checkAuth from '../../middleware/checkAuth.js';
import storage, { imageDirectory, MAX_IMAGE_BYTES } from '../../services/ImageStorageService.js';
import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';
import { assertSafeInput, pickInput } from '../../middleware/requestInput.js';

export function createImageRouter(auth = checkAuth, service = storage) {
  const router = Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 2, fieldSize: 8 * 1024 * 1024, parts: 3 } }).single('imagen');
  router.post('/', auth, (req, res, next) => {
    upload(req, res, async error => {
      if (error) return next(new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
        error.code === 'LIMIT_FILE_SIZE' ? 'La imagen supera el máximo de 5 MB' : 'Envía una sola imagen en el campo imagen', null, error.code === 'LIMIT_FILE_SIZE' ? 413 : 422));
      try {
        // Multer analiza multipart después del middleware global de JSON.
        assertSafeInput(req.body);
        const { imagen, tipo } = pickInput(req.body || {}, ['imagen', 'tipo']);
        const file = await service.save(req.file?.buffer ?? imagen, tipo || 'general');
        const { filepath, ...data } = file;
        res.status(201).json({ status: 'success', data, meta: null, error: null });
      } catch (failure) { next(failure); }
    });
  });
  router.use((req, _res, next) => {
    if (!/^\/(general|fincas|inspecciones|blog|ofertas)-[0-9a-f-]{36}\.webp$/.test(req.path)) return next('router');
    next();
  }, serveStatic(service.directory || imageDirectory, { index: false, dotfiles: 'deny', immutable: true, maxAge: '1y', setHeaders: res => res.setHeader('X-Content-Type-Options', 'nosniff') }));
  return router;
}
export default createImageRouter();
