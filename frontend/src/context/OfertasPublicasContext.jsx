import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/config/clienteAxios.js';
import { getErrorMessage } from '@/lib/httpErrors.js';
import useAuthStore from '@/store/useAuthStore';
import { ROLES } from '@/lib/constants';
import toast from 'react-hot-toast';

export const OfertasPublicasContext = createContext(null);
export function OfertasPublicasProvider({ children }) {
  const role = useAuthStore(state => state.role);
  const userId = useAuthStore(state => state.user?.id);
  const scope = `${role || 'publico'}:${userId || ''}`;
  const [state, setState] = useState({ ofertas: [], compras: [], loading: true, error: null });
  const load = useCallback(async signal => {
    try {
      const [catalog, orders] = await Promise.all([
        api.get('/ofertas-publicas', { signal, strictResponse: true }),
        role === ROLES.COMPRADOR ? api.get('/ofertas-publicas/compras', { signal, strictResponse: true }) : Promise.resolve({ data: [] }),
      ]);
      if (!signal?.aborted) setState({ scope, ofertas: catalog.data, compras: orders.data, loading: false, error: null });
    } catch (error) {
      if (!signal?.aborted) setState({ scope, ofertas: [], compras: [], loading: false, error: getErrorMessage(error) });
    }
  }, [role, scope]);
  useEffect(() => { const controller = new AbortController(); void Promise.resolve().then(() => load(controller.signal)); return () => controller.abort(); }, [load]);
  const comprar = useCallback(async (id, cantidad_sacos, puerto_destino) => {
    try {
      const { data } = await api.post(`/ofertas-publicas/${id}/comprar`, { cantidad_sacos, puerto_destino }, { strictResponse: true });
      toast.success('Pedido registrado. Empresa podrá asignarlo al contenedor de tu destino.');
      await load(); return data;
    } catch (error) { toast.error(getErrorMessage(error)); throw error; }
  }, [load]);
  const value = useMemo(() => ({ ...(state.scope === scope ? state : { ofertas: [], compras: [], loading: true, error: null }), comprar, refetch: load }), [state, scope, comprar, load]);
  return <OfertasPublicasContext.Provider value={value}>{children}</OfertasPublicasContext.Provider>;
}
