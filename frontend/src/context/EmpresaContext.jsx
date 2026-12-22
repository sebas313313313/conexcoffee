import { createEmpresaPrecintosActions } from './empresa/precintos';
import {
  listarOfertasExternas,
  invitarProductorExterno,
  prepararAceptacionOfertaExterna,
  aceptarOfertaExterna,
  listarOfertasLiberadas,
  liberarPreofertaEmpresa,
  aceptarOfertaLiberada,
} from './empresa/ofertasExternas';
import { createContext, useMemo } from 'react';
import { useRoleData } from './shared/useRoleData';
import { empresaData } from './empresa/data';
import { createEmpresaActions, descargarDocumentoPreoferta } from './empresa/actions';
import { selectEmpresaSummary } from './empresa/summary';
import { cargarVentasEmpresa } from './empresa/ventas';
import { cargarTrillaEmpresa, leerBorradoresTrilla, guardarBorradorTrilla, registrarRecepcionTrilla as guardarRecepcionApi, registrarPreparacionTrilla as guardarPreparacionApi } from './empresa/trilla';
import { crearTrillaDemo } from './empresa/trillaDemo';

export const EmpresaContext = createContext(null);

export const EmpresaProvider = ({ children }) => {
  const { state, setters, loading, error, refetch } = useRoleData(empresaData);
  const actions = useMemo(() => createEmpresaActions(state, setters, refetch), [state, setters, refetch]);
  const summary = useMemo(() => selectEmpresaSummary(state), [state]);
  const precintosActions = useMemo(() => createEmpresaPrecintosActions(setters), [setters]);
  const trillaActions=useMemo(()=>({
    registrarRecepcionTrilla:async(...args)=>{const result=await guardarRecepcionApi(...args);await refetch();return result;},
    registrarPreparacionTrilla:async(...args)=>{const result=await guardarPreparacionApi(...args);await refetch();return result;},
  }),[refetch]);
  const value = useMemo(() => ({
    cargarVentasEmpresa,
    cargarTrillaEmpresa,
    crearTrillaDemo,
    leerBorradoresTrilla,
    guardarBorradorTrilla,
    ...trillaActions,
    ...precintosActions,
    listarOfertasExternas,
    invitarProductorExterno,
    prepararAceptacionOfertaExterna,
    aceptarOfertaExterna,
    listarOfertasLiberadas,
    liberarPreofertaEmpresa,
    aceptarOfertaLiberada,
    precintos: state.precintos,
    precintosMeta: state.precintosMeta,
    loading,
    error,
    refetch,
    kpis: summary.kpis,
    actividad: summary.actividad,
    brokers: state.brokers,
    caficultores: state.caficultores,
    fincas: state.fincas,
    contenedores: state.contenedores,
    laboratorios: state.laboratorios,
    muestras: state.muestras,
    preofertas: state.preofertas,
    ofertas: state.ofertas,
    ofertasLibres: state.ofertasLibres,
    tecnicos: state.tecnicos,
    createBroker: actions.createBroker,
    updateBroker: actions.updateBroker,
    createCaficultor: actions.createCaficultor,
    updateCaficultor: actions.updateCaficultor,
    createContenedor: actions.createContenedor,
    updateContenedor: actions.updateContenedor,
    asignarOfertasContenedor: actions.asignarOfertasContenedor,
    retirarOfertaContenedor: actions.retirarOfertaContenedor,
    cambiarEstadoContenedor: actions.cambiarEstadoContenedor,
    eliminarContenedor: actions.eliminarContenedor,
    createLaboratorio: actions.createLaboratorio,
    updateLaboratorio: actions.updateLaboratorio,
    createMuestra: actions.createMuestra,
    updateMuestra: actions.updateMuestra,
    createPreoferta: actions.createPreoferta,
    updatePreoferta: actions.updatePreoferta,
    asignarTecnico: actions.asignarTecnico,
    asignarLaboratorio: actions.asignarLaboratorio,
    decidirCompra: actions.decidirCompra,
    comprasOfertas: state.comprasOfertas ?? [],
    consultarResultadosLaboratorio: actions.consultarResultadosLaboratorio,
    consultarDetallePreoferta: actions.consultarDetallePreoferta,
    descargarDocumentoPreoferta,
    createOferta: actions.createOferta,
    updateOferta: actions.updateOferta,
    updateOfertaLibre: actions.updateOfertaLibre,
    createTecnico: actions.createTecnico,
    updateTecnico: actions.updateTecnico,
  }), [state, precintosActions, trillaActions, actions, loading, error, refetch, summary]);

  return <EmpresaContext.Provider value={value}>{children}</EmpresaContext.Provider>;
};
