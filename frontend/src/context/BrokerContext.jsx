import { createContext, useMemo } from 'react';
import { useRoleData } from './shared/useRoleData';
import { brokerData } from './broker/data';
import { selectBrokerSummary, selectCarteraBroker } from './broker/summary';
import useAuthStore from '@/store/useAuthStore';
import { createBrokerReadActions, createBrokerMuestrasActions, createBrokerPedidosActions, createBrokerEventosActions } from './broker/actions';

export const BrokerContext = createContext(null);

export const BrokerProvider = ({ children }) => {
  const { state, setters, loading, error, refetch } = useRoleData(brokerData);
  const paisOperacion = useAuthStore((s) => s.user?.pais_operacion);
  const cartera = useMemo(() => selectCarteraBroker(state, paisOperacion), [state, paisOperacion]);
  const summary = useMemo(() => selectBrokerSummary(state), [state]);
  const readActions = useMemo(() => createBrokerReadActions(), []);
  const muestrasActions = useMemo(() => createBrokerMuestrasActions(setters), [setters]);
  const pedidosActions = useMemo(() => createBrokerPedidosActions(refetch), [refetch]);
  const eventosActions = useMemo(() => createBrokerEventosActions(refetch), [refetch]);
  const value = useMemo(() => ({
    loading,
    error,
    refetch,
    consultarOferta: readActions.consultarOferta,
    ...muestrasActions,
    ...pedidosActions,
    ...eventosActions,
    stats: summary.stats,
    negociaciones: state.negociaciones,
    contenedores: state.contenedores,
    ofertasLibres: state.ofertasLibres,
    muestras: state.muestras,
    enviosMuestras: state.enviosMuestras,
    ventas: state.ventas,
    compradores: state.compradores,
    cartera,
    eventos: state.eventos,
    paisesDestino: ['Todos los Países', ...new Set(state.contenedores.map(row => row.pais_destino).filter(Boolean))],
  }), [state, summary, cartera, loading, error, refetch, readActions, muestrasActions, pedidosActions, eventosActions]);

  return <BrokerContext.Provider value={value}>{children}</BrokerContext.Provider>;
};
