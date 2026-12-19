import api from '@/config/clienteAxios.js';
import { readRoleCollection } from '../shared/readRoleCollection';

export async function cargarTrillaEmpresa(empresaId, signal) {
  const [response,laboratorios] = await Promise.all([
    api.get('/trillas',{signal,strictResponse:true}),
    readRoleCollection(api,{url:'/laboratorios',params:{empresa_id:empresaId},allPages:true,strictResponse:true},signal),
  ]);
  return { lotes:response.data.map(mapTrilla),laboratorios,contenedores:[],evaluaciones:[] };
}

export function mapTrilla(row) {
  return { ...row,origenReal:true,clave:row.oferta_id,ofertaId:row.oferta_id,codigo:row.codigo_preoferta,
    caficultor:[row.nombres,row.apellidos].filter(Boolean).join(' '),finca:row.nombre_finca,
    identificacion:row.numero_documento,telefono:row.telefono_movil,kilosVendidos:Number(row.cantidad_kg),
    laboratorio:row.nombre_laboratorio,
    recepcion:row.trilla_id ? {pesoRecibido:Number(row.peso_recibido_kg),laboratorioId:row.laboratorio_id,
      fecha:row.fecha_recepcion,observaciones:row.observaciones_recepcion} : null,
    evaluacion:row.informe_id ? {...row,id:row.informe_id} : null,
    preparacion:row.evaluacion_id ? {estado:row.estado,evaluacionId:row.evaluacion_id,malla:row.malla,norma:row.norma,
      empaqueKg:row.empaque_kg,excelsoKg:row.excelso_kg??'',pasillasKg:row.pasillas_kg??'',observaciones:row.observaciones} : null,
  };
}

export async function registrarRecepcionTrilla(preId,payload) {
  const {data}=await api.put('/trillas/preoferta/'+preId+'/recepcion',payload,{strictResponse:true});return data;
}
export async function registrarPreparacionTrilla(preId,payload,consolidar) {
  const {data}=await api.put('/trillas/preoferta/'+preId+'/preparacion',{...payload,consolidar},{strictResponse:true});return data;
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
