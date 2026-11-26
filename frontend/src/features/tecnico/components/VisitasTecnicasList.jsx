import { useState } from 'react';
import { useVisitasTecnicas } from '../hooks/useTecnicoData';
import { QueryState } from '@/components/feedback';
import { ClipboardCheck } from 'lucide-react';
import InspeccionTecnicaWizard from './InspeccionTecnicaWizard';

export default function VisitasTecnicasList() {
  const query = useVisitasTecnicas();
  const visitas = (query.data ?? []).filter((v) => v.estado === 'Pendiente');
  const [visitaSeleccionada, setVisitaSeleccionada] = useState(null);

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
                {v.caficultor} • {v.municipio || 'Cauca'}
              </p>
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
