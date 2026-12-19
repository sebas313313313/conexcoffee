/**
 * Extrae un mensaje legible de un error de Axios (soporta formato CC-XXXX del backend).
 */
export function getErrorMessage(error, fallback = 'Ocurrió un error inesperado') {
  if (typeof error === 'string') return error;
  if (error?.code === 'ECONNABORTED') return 'La solicitud tardó demasiado. Intenta de nuevo.';
  if (!error?.response) return error?.message || 'No se pudo conectar con el servidor.';
  const resData = error.response.data;
  if (typeof resData?.error?.message === 'string') return resData.error.message;
  if (typeof resData?.message === 'string') return resData.message;
  if (typeof resData?.msg === 'string') return resData.msg;
  if (typeof resData?.error === 'string') return resData.error;
  return fallback;
}

