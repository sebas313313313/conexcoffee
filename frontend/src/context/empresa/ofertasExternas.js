import api from '@/config/clienteAxios.js';

const resource = '/ofertas-productores-externos';

export async function listarOfertasExternas(page, signal) {
  const response = await api.get(resource, { params: { page }, signal, strictResponse: true });
  return { ofertas: response.data, hayMas: response.meta?.hasNext };
}

export async function invitarProductorExterno(id) {
  await api.post(`${resource}/${id}/invitar`, {}, { strictResponse: true });
}

export async function prepararAceptacionOfertaExterna(id) {
  const response = await api.post(`${resource}/${id}/preparar-aceptacion`, {}, { strictResponse: true });
  return response.data;
}

export async function aceptarOfertaExterna(id, contrasena) {
  const response = await api.post(`${resource}/${id}/aceptar`, { contrasena }, { strictResponse: true });
  return response.data;
}

export async function listarOfertasLiberadas(page, signal) {
  const response = await api.get(`${resource}/liberadas`, { params: { page }, signal, strictResponse: true });
  return { ofertas: response.data, hayMas: response.meta?.hasNext };
}

export async function liberarPreofertaEmpresa(id) {
  const response = await api.post(`${resource}/liberadas/${id}/liberar`, {}, { strictResponse: true });
  return response.data;
}

export async function aceptarOfertaLiberada(id) {
  const response = await api.post(`${resource}/liberadas/${id}/aceptar`, {}, { strictResponse: true });
  return response.data;
}
