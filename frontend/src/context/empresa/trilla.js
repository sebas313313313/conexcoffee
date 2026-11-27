import api from '@/lib/axios';
import { readRoleCollection } from '../shared/readRoleCollection';
import { seleccionarContenedoresTrilla } from './modeloTrilla.js';

export async function cargarTrillaEmpresa(empresaId, signal) {
  const leer = (url, params) => readRoleCollection(api, { url, params, allPages: true, strictResponse: true }, signal);
  const porIds = async (url, campo, ids) => {
    const unicos = [...new Set(ids.filter(Boolean))];
    const resultado = [];
    for (let inicio = 0; inicio < unicos.length; inicio += 30) {
      resultado.push(...await leer(url, { [campo]: unicos.slice(inicio, inicio + 30) }));
    }
    return resultado;
  };
  const contenedores = (await leer('/contenedores-virtuales', { empresa_exportadora_id: empresaId }))
    .filter((item) => String(item.empresa_exportadora_id) === String(empresaId)
      && ['LLENO_CERRADO', 'EN_PREPARACION_PUERTO'].includes(item.estado));
  const pedidos = await porIds('/pedidos-internacionales', 'contenedor_id', contenedores.map((item) => item.id));
  const [preofertas, pagos, laboratorios] = await Promise.all([
    porIds('/preofertas', 'id', pedidos.map((item) => item.preoferta_id)),
    porIds('/pagos', 'pedido_id', pedidos.map((item) => item.id)),
    leer('/laboratorios', { empresa_id: empresaId }),
  ]);
  const [caficultores, fincas, variedades, evaluaciones] = await Promise.all([
    porIds('/caficultores', 'id', preofertas.map((item) => item.caficultor_id)),
    porIds('/fincas', 'id', preofertas.map((item) => item.finca_id)),
    preofertas.length ? leer('/variedades-cafe') : [],
    porIds('/evaluaciones-fisicas', 'preoferta_id', preofertas.map((item) => item.id)),
  ]);
  return {
    contenedores: seleccionarContenedoresTrilla({ empresaId, contenedores, pedidos, pagos, preofertas, caficultores, fincas, variedades }),
    laboratorios: laboratorios.filter((item) => String(item.empresa_id) === String(empresaId)),
    evaluaciones,
  };
}

export const claveBorradoresTrilla = (empresaId, prueba = false) => `empresa:trilla${prueba ? '-demo' : ''}:v1:${empresaId}`;

export function leerBorradoresTrilla(empresaId, prueba = false) {
  try {
    const datos = JSON.parse(localStorage.getItem(claveBorradoresTrilla(empresaId, prueba)));
    return datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {};
  } catch { return {}; }
}

export function guardarBorradorTrilla(empresaId, clave, registro, prueba = false) {
  const siguientes = { ...leerBorradoresTrilla(empresaId, prueba), [clave]: registro };
  // No se anuncia éxito si el navegador no puede persistir el borrador.
  localStorage.setItem(claveBorradoresTrilla(empresaId, prueba), JSON.stringify(siguientes));
  window.dispatchEvent(new Event('empresa-trilla-actualizada'));
  return siguientes;
}
