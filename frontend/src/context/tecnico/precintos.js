import axiosClient from '../../config/clienteAxios.js';
import { getErrorMessage } from '../../lib/httpErrors.js';
import toast from 'react-hot-toast';

export function createTecnicoPrecintosActions({ setPrecintos, setPrecintosMeta }) {
  const validarPrecintoMuestra = async (codigo, preofertaId) => {
    const { data } = await axiosClient.post('/inventario-precintos-qr/validar-muestra',
      { codigo, preoferta_id: preofertaId }, { strictResponse: true });
    return data;
  };
  const cargarMisPrecintos = async (page = 1) => {
    const { data, meta } = await axiosClient.get('/inventario-precintos-qr', {
      params: { page, limit: 100 }, strictResponse: true,
    });
    setPrecintos(Array.isArray(data) ? data : []);
    setPrecintosMeta(meta);
  };

  const vincularSaco = async (payload,{continuo=false}={}) => {
    try {
      const { data } = await axiosClient.post('/inventario-precintos-qr/vincular-saco', payload, { strictResponse: true });
      if(!continuo) {
        try {await cargarMisPrecintos(1);} catch {toast.error('El saco quedó vinculado. Actualiza para consultar el inventario.');}
        toast.success('Saco vinculado al precinto');
      }
      return data;
    } catch (error) { if(!continuo)toast.error(getErrorMessage(error)); throw error; }
  };

  const cargarFlujoPrecinto = async (token) => {
    const { data } = await axiosClient.get(`/trazabilidad-escaneos/flujo/${token}`, { strictResponse: true });
    return data;
  };

  const corregirVinculo = async (token, payload) => {
    try {
      const { data } = await axiosClient.patch(`/inventario-precintos-qr/vinculos/${token}`, payload, { strictResponse: true });
      await cargarMisPrecintos(1);
      toast.success('Vinculación corregida');
      return data;
    } catch (error) { toast.error(getErrorMessage(error)); throw error; }
  };

  const cargarSacosPreoferta = async (preofertaId) => {
    if (!preofertaId) return [];
    const { data } = await axiosClient.get(`/sacos-cafe/preoferta/${preofertaId}`, { strictResponse: true });
    return Array.isArray(data) ? data : [];
  };

  return { validarPrecintoMuestra, cargarMisPrecintos, vincularSaco, cargarFlujoPrecinto, corregirVinculo, cargarSacosPreoferta };
}
