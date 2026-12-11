import { useEffect, useState } from 'react';
import { useOfertasExternas } from '@/hooks/useOfertasExternas';

const selectClass = 'mt-1.5 w-full rounded-lg border border-surface-300 bg-white px-3.5 py-2.5 text-surface-900 disabled:bg-surface-50 disabled:text-surface-500';

export default function UbicacionOfertaFields({ disabled }) {
  const { consultarUbicaciones } = useOfertasExternas();
  const [catalogo, setCatalogo] = useState(null);
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  const [departamento, setDepartamento] = useState('');
  const [municipio, setMunicipio] = useState('');
  const municipios = catalogo?.find(item => item.departamento === departamento)?.municipios || [];

  useEffect(() => {
    const controller = new AbortController();
    consultarUbicaciones(controller.signal).then(data => {
      if (!controller.signal.aborted) {
        if (!Array.isArray(data) || !data.length) throw new Error('Catálogo no disponible');
        setCatalogo(data); setError(false);
      }
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [consultarUbicaciones, intento]);

  return <>
    <label className="block text-sm font-medium text-surface-700">Departamento de origen
      <select name="departamento" required value={departamento} disabled={disabled || !catalogo}
        onChange={event => { setDepartamento(event.target.value); setMunicipio(''); }} className={selectClass}>
        <option value="" disabled>{catalogo ? 'Selecciona el departamento' : error ? 'Catálogo no disponible' : 'Cargando departamentos…'}</option>
        {catalogo?.map(item => <option key={item.departamento} value={item.departamento}>{item.departamento}</option>)}
      </select>
    </label>
    <label className="block text-sm font-medium text-surface-700">Municipio de origen
      <select name="municipio" required value={municipio} disabled={disabled || !departamento}
        onChange={event => setMunicipio(event.target.value)} className={selectClass}>
        <option value="" disabled>{departamento ? 'Selecciona el municipio' : 'Primero selecciona un departamento'}</option>
        {municipios.map(nombre => <option key={nombre} value={nombre}>{nombre}</option>)}
      </select>
    </label>
    {error && <p role="alert" className="text-sm text-danger-700 sm:col-span-2">No se pudo cargar el catálogo de ubicaciones. <button type="button" className="font-semibold underline" onClick={() => { setError(false); setIntento(value => value + 1); }}>Reintentar</button></p>}
  </>;
}
