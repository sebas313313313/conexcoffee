import { useContext } from 'react';
import { OfertasPublicasContext } from '@/context/OfertasPublicasContext';
export function useOfertasPublicas() {
  const context = useContext(OfertasPublicasContext);
  if (!context) throw new Error('Usa OfertasPublicasProvider para consultar las ofertas');
  return context;
}
