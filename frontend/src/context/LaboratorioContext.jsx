import {createReunionesActions} from './laboratorio/reuniones';
import { createLaboratorioQrActions } from './laboratorio/qr';
import { createContext, useMemo } from 'react';
import { useRoleData } from './shared/useRoleData';
import { laboratorioData } from './laboratorio/data';
import { createLaboratorioActions } from './laboratorio/actions';
import { selectLaboratorioSummary } from './laboratorio/summary';

export const LaboratorioContext = createContext(null);

export const LaboratorioProvider = ({ children }) => {
  const { state, setters, loading, error, refetch } = useRoleData(laboratorioData);
  const actions = useMemo(() => createLaboratorioActions(state, setters, refetch), [state, setters, refetch]);
  const reunionesActions=useMemo(()=>createReunionesActions(refetch),[refetch]);
  const summary = useMemo(() => selectLaboratorioSummary(state), [state]);
  const qrActions = useMemo(() => createLaboratorioQrActions(refetch), [refetch]);
  const value = useMemo(() => ({
    ...qrActions,
    ...reunionesActions,
    reunionesCatacion:state.reunionesCatacion,
    loading,
    error,
    refetch,
    stats: summary.stats,
    muestrasResumen: summary.muestrasResumen,
    catadores: state.catadores,
    analisisFisicos: state.analisisFisicos,
    preofertasAsignadas: state.preofertasAsignadas,
    trillasPendientes:state.trillasPendientes,
    registrarEvaluacionTrilla:actions.registrarEvaluacionTrilla,
    registrarAnalisisPreoferta: actions.registrarAnalisisPreoferta,
    analisisSensoriales: state.analisisSensoriales,
    hojasCatacion: state.hojasCatacion,
    muestras: state.muestras,
    resultados: state.resultados,
    createCatador: actions.createCatador,
    updateCatador: actions.updateCatador,
    createAnalisisFisico: actions.createAnalisisFisico,
    updateAnalisisFisico: actions.updateAnalisisFisico,
    createMuestra: actions.createMuestra,
    updateMuestra: actions.updateMuestra,
    updateResultado: actions.updateResultado,
  }), [state, qrActions, actions, loading, error, refetch, summary,reunionesActions]);

  return <LaboratorioContext.Provider value={value}>{children}</LaboratorioContext.Provider>;
};
