import { useId, useState } from 'react';
import { MapPin } from 'lucide-react';
import { departamentosFincas, filtrarFincasDepartamento, puntosFincas } from '@/lib/fincasMapa';
import { enlacesGoogleMaps } from '@/lib/ubicacionFinca';
import MapaFincaIgac from './MapaFincaIgac';

export default function MapaFincas({ fincas = [], titulo = 'Mapa de fincas', departamento, onDepartamentoChange, onVerDetalle }) {
  const [filter, setFilter] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [focusId, setFocusId] = useState(null);
  const selectId = useId();
  const current = departamento ?? filter;
  const filtradas = filtrarFincasDepartamento(fincas, current);
  const puntos = puntosFincas(filtradas);
  const selected = puntos.find(p => p.id === selectedId);
  const focused = puntos.find(p => p.id === focusId);
  const shown = focused ? [focused] : puntos;
  const links = selected ? enlacesGoogleMaps(selected.lat, selected.lng) : null;
  const change = value => {
    setFilter(value); onDepartamentoChange?.(value); setSelectedId(null); setFocusId(null);
  };

  return <section aria-label={titulo} className="space-y-4 rounded-2xl border border-surface-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h2 className="flex items-center gap-2 text-lg font-bold text-surface-900"><MapPin className="h-5 w-5 text-brand-terracota" />{titulo}</h2>
        <p role="status" className="mt-1 text-sm text-surface-600">{puntos.length} de {filtradas.length} {filtradas.length === 1 ? 'finca con ubicación para mostrar.' : 'fincas con ubicación para mostrar.'}</p></div>
      <label htmlFor={selectId} className="text-sm font-semibold text-surface-700">Departamento
        <select id={selectId} value={current} onChange={e => change(e.target.value)} className="mt-1 block w-full rounded-lg border border-surface-200 bg-white p-2 sm:min-w-56">
          <option value="">Todos los departamentos</option>
          {departamentosFincas(fincas).map(d => <option key={d.id} value={d.id}>{d.nombre} ({d.cantidad})</option>)}
        </select>
      </label>
    </div>
    {filtradas.length > puntos.length && <p className="text-sm text-surface-600">{filtradas.length - puntos.length} {filtradas.length - puntos.length === 1 ? 'finca no tiene coordenadas válidas.' : 'fincas no tienen coordenadas válidas.'} Completa su latitud y longitud para incluirlas en el mapa.</p>}
    {puntos.length ? <>
      <MapaFincaIgac key={`${current}:${focused?.id || 'todas'}`} puntos={shown} seleccionadoId={selectedId} onSeleccionar={setSelectedId} nombre={titulo} className="h-80 sm:h-96" />
      <p className="text-xs text-surface-500">Pulsa un punto o el nombre de una finca para consultar su ubicación. Las fincas ubicadas en el mismo punto se pueden seleccionar en la lista.</p>
      <div className="flex max-h-40 flex-wrap gap-2 overflow-auto" aria-label="Fincas del mapa">{puntos.map(p => <button key={p.id} type="button" aria-pressed={p.id === selectedId}
        onClick={() => { setSelectedId(p.id); setFocusId(p.id); }} className={`rounded-lg border px-3 py-2 text-left text-xs ${p.id === selectedId ? 'border-brand-terracota bg-brand-tint text-brand-terracota' : 'border-surface-200 text-surface-700 hover:bg-surface-50'}`}>{p.nombre}<span className="ml-2 text-surface-500">{p.finca.municipio}</span></button>)}</div>
      <button type="button" onClick={() => { setFocusId(null); setSelectedId(null); }} className="text-sm font-semibold text-brand-terracota">Mostrar todas las fincas del filtro</button>
      {selected && <div className="space-y-2 rounded-xl border border-surface-200 bg-surface-50 p-4">
        <h3 className="font-bold text-surface-900">{selected.nombre}</h3>
        <p className="text-sm text-surface-600">{[selected.finca.vereda, selected.finca.municipio, selected.finca.departamento].filter(Boolean).join(' · ')}</p>
        <p className="text-xs text-surface-500">{selected.lat}, {selected.lng}</p>
        <div className="flex flex-wrap gap-4 text-sm font-semibold text-brand-terracota">
          {onVerDetalle && <button type="button" onClick={() => onVerDetalle(selected.finca)}>Ver detalle de la finca</button>}
          <a href={links.mapa} target="_blank" rel="noopener noreferrer">Ver en Google Maps</a>
          <a href={links.ruta} target="_blank" rel="noopener noreferrer">Cómo llegar en Google Maps</a>
        </div>
      </div>}
    </> : <p className="rounded-xl bg-surface-50 p-6 text-center text-sm text-surface-500">{filtradas.length ? 'Aún no hay fincas con ubicación válida en este filtro.' : 'No hay fincas registradas en este filtro.'}</p>}
  </section>;
}
