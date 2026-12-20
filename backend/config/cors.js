// Función para normalizar orígenes (elimina rutas como /login o slashes finales)
const normalizeOrigin = (rawOrigin) => {
  if (!rawOrigin) return '';
  try {
    const parsed = new URL(rawOrigin);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return rawOrigin.replace(/\/+$/, '');
  }
};

// Configuración CORS restrictiva con soporte integral para desarrollo local
export function createCorsOptions(env = process.env) {
  const allowedOrigins = [
    env.FRONTEND_URL,
    'https://conexcoffee-alpha.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:5174',
    'http://localhost:4173',
    ...(env.EXTRA_ALLOWED_ORIGINS ? env.EXTRA_ALLOWED_ORIGINS.split(',').map(o => o.trim()) : [])
  ].filter(Boolean).map(normalizeOrigin);

  return {
    origin: (origin, callback) => {
      // Permitir solicitudes sin origin (Postman, curl, apps móviles, scripts)
      if (!origin) return callback(null, true);

      const cleanOrigin = normalizeOrigin(origin);
      const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(cleanOrigin);
      const isAllowed = allowedOrigins.includes(cleanOrigin) ||
                        allowedOrigins.includes(origin) ||
                        env.NODE_ENV === 'development' ||
                        isLocalhost;

      if (isAllowed) {
        callback(null, true);
      } else {
        console.warn(`[CORS BLOQUEADO] Origen no permitido: "${origin}". Permitidos:`, allowedOrigins);
        callback(new Error(`Bloqueado por CORS: El origen ${origin} no está autorizado.`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'Cache-Control', 'Pragma', 'X-Idempotency-Key', 'X-PaymentsWay-Signature', 'X-Signature'],
    optionsSuccessStatus: 200
  };

}
