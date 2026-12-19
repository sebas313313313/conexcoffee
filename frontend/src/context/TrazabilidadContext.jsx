import { useCallback, useState } from 'react';
import axiosClient from '@/config/clienteAxios.js';
import { TrazabilidadContext } from './TrazabilidadContextValue';
import { consultarTrazabilidad } from './trazabilidad/consulta';

export function TrazabilidadProvider({ children }) {
  const [ficha, setFicha] = useState(null);
  const [flujo, setFlujo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [errorFlujo,setErrorFlujo] = useState(null);

  const cargar = useCallback(async (token, rol, signal) => {
    setLoading(true);
    setError(null);
    setErrorFlujo(null);
    setFicha(null);
    setFlujo(null);
    try {
      const result=await consultarTrazabilidad(axiosClient,token,rol,signal);
      if(signal?.aborted)return;
      setFicha(result.ficha);setFlujo(result.flujo);setError(result.error);setErrorFlujo(result.errorFlujo);
    } catch (err) { if(!signal?.aborted)setError(err); }
    finally { if(!signal?.aborted)setLoading(false); }
  }, []);

  return (
    <TrazabilidadContext.Provider value={{ ficha, flujo, loading, error, errorFlujo, cargar }}>
      {children}
    </TrazabilidadContext.Provider>
  );
}
