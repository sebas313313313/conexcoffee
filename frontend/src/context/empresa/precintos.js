import { createPreparacionQrActions } from '../shared/preparacionQr';
import axiosClient from '../../config/clienteAxios.js';
import { getErrorMessage } from '../../lib/httpErrors.js';
import toast from 'react-hot-toast';

export function createEmpresaPrecintosActions({ setPrecintos, setPrecintosMeta }) {
  const despacharMuestraBroker = async (id,payload) => {
    const {data}=await axiosClient.post(`/inventario-precintos-qr/${encodeURIComponent(id)}/despacho-broker`,payload,{strictResponse:true});
    return data;
  };
  const cargarPrecintos = async (page = 1) => {
    const { data, meta } = await axiosClient.get('/inventario-precintos-qr', {
      params: { page, limit: 100 }, strictResponse: true,
    });
    setPrecintos(Array.isArray(data) ? data : []);
    setPrecintosMeta(meta);
  };

  const anularPrecinto = async (id, motivo) => {
    try {
      await axiosClient.patch(`/inventario-precintos-qr/${id}/anular`, { motivo }, { strictResponse: true });
      await cargarPrecintos(1);
      toast.success('Precinto anulado');
    } catch (error) { toast.error(getErrorMessage(error)); throw error; }
  };

  return { ...createPreparacionQrActions(), cargarPrecintos, anularPrecinto, despacharMuestraBroker };
}
