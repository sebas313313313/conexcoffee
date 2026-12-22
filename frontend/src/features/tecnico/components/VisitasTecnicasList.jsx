import { useState } from 'react';
import { useVisitasTecnicas } from '../hooks/useTecnicoData';
import { QueryState } from '@/components/feedback';
import { ClipboardCheck } from 'lucide-react';
import InspeccionTecnicaWizard from './InspeccionTecnicaWizard';
import { ModalBase } from '@/components/modals';
import FincaMapa from '@/components/data-display/FincaMapa';
import { enlacesGoogleMaps } from '@/lib/ubicacionFinca';

export default function VisitasTecnicasList() {
  const query = useVisitasTecnicas();
  const visitas = (query.data ?? []).filter((v) => v.estado === 'Pendiente');
  const [visitaSeleccionada, setVisitaSeleccionada] = useState(null);
  const [fincaMapa, setFincaMapa] = useState(null);

  if (query.isLoading || query.isError) {
    return <QueryState query={query} />;
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => query.refetch?.()}
        className="text-sm font-medium text-brand-terracota hover:underline">
        Actualizar asignaciones
      </button>
      {visitas.length === 0 ? (
        <p className="text-sm text-surface-500 py-4 text-center">
          No hay visitas técnicas programadas por el momento.
        </p>
      ) : (
        visitas.map((v) => (
          <div
            key={v.id}
            className="p-4 rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100/70 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
          >
            <div>
              <span className="text-xs font-mono font-medium text-primary-600 bg-primary-50 px-2 py-0.5 rounded">
                {v.codigo || v.id}
              </span>
              <h3 className="font-semibold text-surface-900 mt-1">{v.finca || 'Finca Asignada'}</h3>
              <p className="text-xs text-surface-500">
                {[v.caficultor, v.municipio].filter(Boolean).join(' · ')}
              </p>
              {v.finca_cargada === false ? <p className="mt-2 text-xs text-surface-500">No se pudo cargar la ficha de la finca asignada. Pulsa «Actualizar asignaciones» para volver a consultarla.</p> : enlacesGoogleMaps(v.latitud, v.longitud) ? <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-brand-terracota">
                <button type="button" onClick={() => setFincaMapa(v)}>Ver finca en el mapa</button>
                <a href={enlacesGoogleMaps(v.latitud, v.longitud).ruta} target="_blank" rel="noopener noreferrer">Cómo llegar en Google Maps</a>
              </div> : <p className="mt-2 text-xs text-surface-500">La finca aún no tiene coordenadas registradas. Solicítalas al productor antes de la visita.</p>}
            </div>

            <div className="flex items-center gap-3 self-end sm:self-center">
              <div className="text-right hidden sm:block">
                <span className="text-xs font-semibold text-surface-800 bg-white border border-surface-200 px-2.5 py-1 rounded-md shadow-xs inline-block">
                  {v.fecha || 'Programada'}
                </span>
                <p className="text-xs text-surface-600 mt-1">{v.motivo || 'Inspección de Cosecha'}</p>
              </div>

              <button
                type="button"
                onClick={() => setVisitaSeleccionada(v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-terracota hover:bg-brand-terracota-dark text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <ClipboardCheck className="h-4 w-4" />
                Realizar Inspección
              </button>
            </div>
          </div>
        ))
      )}

      {/* Modal Wizard de Inspección Técnica en Finca */}
      <ModalBase isOpen={Boolean(fincaMapa)} onClose={() => setFincaMapa(null)} title={fincaMapa?.finca || 'Ubicación de la finca'}>
        {fincaMapa && <FincaMapa lat={fincaMapa.latitud} lng={fincaMapa.longitud} nombre={fincaMapa.finca} className="h-72" />}
      </ModalBase>
      {visitaSeleccionada && (
        <InspeccionTecnicaWizard
          isOpen={Boolean(visitaSeleccionada)}
          onClose={() => setVisitaSeleccionada(null)}
          visita={visitaSeleccionada}
          onCompletado={() => {
            setVisitaSeleccionada(null);
            query.refetch?.();
          }}
        />
      )}
    </div>
  );
}
