import { API_BASE_URL } from '../lib/env.js';
import { createClienteAxios } from './createClienteAxios.js';

let unauthorizedHandler = null;

/** El Provider de la aplicación inyecta la limpieza de sesión. */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// Única instancia compartida por todos los Context y módulos de la aplicación.
const clienteAxios = createClienteAxios("https://api.conexcoffee.co/api", () => {
  if (typeof unauthorizedHandler === 'function') unauthorizedHandler();
});

export default clienteAxios;
