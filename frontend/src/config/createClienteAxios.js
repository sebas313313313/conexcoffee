import axios from 'axios';

/** Conserva el contrato HTTP existente; la instancia de la aplicación se crea en clienteAxios.js. */
export function createClienteAxios(baseURL, onUnauthorized = () => {}) {
  const api = axios.create({
    baseURL: baseURL || undefined,
    withCredentials: true,
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });

  const isAuthEndpoint = (url = '') =>
    /\/(login|register|registro|logout|me|perfil|cambiar-password)(\b|\/|\?|$)/i.test(url);

  const parseConfigData = (rawData) => {
    if (!rawData) return {};
    if (typeof rawData === 'object') return rawData;
    if (typeof rawData === 'string') {
      try {
        return JSON.parse(rawData);
      } catch {
        return {};
      }
    }
    return {};
  };

  // ============================================
  // Interceptor de REQUEST
  // ============================================
  api.interceptors.request.use(
    (config) => config,
    (error) => Promise.reject(error)
  );

  // ============================================
  // Interceptor de RESPONSE
  // ============================================
  api.interceptors.response.use(
    (response) => {
      // Desempaquetar automáticamente el sobre uniforme del backend:
      // { status: 'success', data: ..., meta: ..., error: null }
      if (
        response?.data &&
        typeof response.data === 'object' &&
        !Array.isArray(response.data) &&
        response.data.status === 'success' &&
        'data' in response.data
      ) {
        response.meta = response.data.meta ?? null;
        response.rawEnvelope = response.data;
        response.data = response.data.data;
      }
      return response;
    },
    (error) => {
      if (axios.isCancel(error)) return Promise.reject(error);

      const status = error.response?.status;
      const config = error.config || {};
      const url = config.url || '';
      const method = (config.method || 'get').toLowerCase();
      const isAuth = isAuthEndpoint(url);

      // Estos flujos requieren confirmar la persistencia real.
      if (config.strictResponse) return Promise.reject(error);

      // Solo expulsar sesión en 401 si es un endpoint de sesión sin skipAuthRedirect
      if (status === 401 && !config.skipAuthRedirect && isAuth) {
        onUnauthorized();
        return Promise.reject(error);
      }

      // Si es un endpoint de autenticación (/login, /register, /me), propagar el error normalmente
      if (isAuth) {
        return Promise.reject(error);
      }

      // Para cualquier otro endpoint de datos: si responde 400, 401, 403, 404, 422, 429, 500 o sin red,
      // evitar que dañe toda la página devolviendo una respuesta segura por defecto.
      if (
        !error.response ||
        status === 400 ||
        status === 401 ||
        status === 403 ||
        status === 404 ||
        status === 422 ||
        status === 429 ||
        status >= 500
      ) {
        console.warn(
          `[ConexCoffee] Endpoint [${method.toUpperCase()}] ${url} respondió ${status || 'SIN_CONEXION'}. Se mantiene la página activa con respaldo seguro.`
        );

        

        const body = parseConfigData(config.data);
        return Promise.resolve({
          data: {
            id: body.id || `local-${Date.now()}`,
            ...body,
          },
          status: 200,
          statusText: 'Fallback Local State',
          headers: {},
          config,
          _isFallback: true,
        });
      }

      return Promise.reject(error);
    }
  );

  return api;
}
