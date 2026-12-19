import api from '@/config/clienteAxios.js';

export async function cargarTrmVigente(signal) {
  const { data } = await api.get('/preofertas/trm-vigente', { signal, strictResponse: true });
  if (!(Number(data?.tasa) > 0) || !data?.fecha) {
    throw new Error('La TRM vigente aún no está disponible.');
  }
  return { tasa: Number(data.tasa), fecha: data.fecha };
}
