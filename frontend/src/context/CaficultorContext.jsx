import { createContext, useMemo } from 'react';
import { useRoleData } from './shared/useRoleData';
import { caficultorData } from './caficultor/data';
import { createCaficultorActions } from './caficultor/actions';
import api from '@/config/clienteAxios.js';

const consultarUbicaciones = async signal => (await api.get('/ofertas-productores-externos/ubicaciones', { signal, strictResponse: true })).data;
const obtenerCertificacionFinca = async id => (await api.get(`/fincas/${id}/certificacion`, {
  responseType: 'blob', strictResponse: true,
})).data;
const consultarPrecioPublicacion = async (signal) => (await api.get('/preofertas/precio-publicacion', { signal, strictResponse: true })).data;
const consultarAnalisisAdjuntos = async (id, signal) => (await api.get(`/preofertas/${id}/analisis-adjuntos`, { signal, strictResponse: true })).data;
const descargarAnalisisAdjunto = async (id, tipo) => (await api.get(`/preofertas/${id}/analisis-adjuntos/${tipo}`, {
  responseType: 'blob', strictResponse: true,
})).data;

export const CaficultorContext = createContext(null);

export const CaficultorProvider = ({ children }) => {
  const { state, setters, loading, error, refetch } = useRoleData(caficultorData);
  const actions = useMemo(() => createCaficultorActions(state, setters), [state, setters]);
  const value = useMemo(() => ({
    loading,
    error,
    refetch,
    fincas: state.fincas,
    empresaVinculada: state.empresaVinculada,
    consultarUbicaciones,
    obtenerCertificacionFinca,
    consultarPrecioPublicacion,
    consultarAnalisisAdjuntos,
    descargarAnalisisAdjunto,
    lotes: state.lotes,
    preofertas: state.preofertas,
    ofertas: state.ofertas,
    variedades: state.variedades,
    createFinca: actions.createFinca,
    updateFinca: actions.updateFinca,
    createLote: actions.createLote,
    updateLote: actions.updateLote,
    createPreoferta: actions.createPreoferta,
    updatePreoferta: actions.updatePreoferta,
    createOferta: actions.createOferta,
    updateOferta: actions.updateOferta,
  }), [state, actions, loading, error, refetch]);

  return <CaficultorContext.Provider value={value}>{children}</CaficultorContext.Provider>;
};
