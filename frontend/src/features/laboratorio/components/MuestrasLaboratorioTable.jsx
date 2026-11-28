import { useMuestrasResumen } from '../hooks/useLaboratorioData';
import { QueryState } from '@/components/feedback';

export default function MuestrasLaboratorioTable() {
  const query = useMuestrasResumen();
  const muestras = query.data ?? [];

  if (query.isLoading || query.isError || query.error) {
    return <QueryState query={{...query,isError:Boolean(query.isError||query.error)}} />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <caption className="sr-only">Últimos análisis físicos registrados por tu laboratorio</caption>
        <thead className="text-xs uppercase bg-surface-50 text-surface-600 border-b border-surface-200">
          <tr>
            <th className="py-3 px-4">Código</th>
            <th className="py-3 px-4">Finca / Caficultor</th>
            <th className="py-3 px-4">Variedad</th>
            <th className="py-3 px-4">Humedad</th>
            <th className="py-3 px-4">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-surface-200">
          {muestras.map((m) => (
            <tr key={m.id} className="hover:bg-surface-50 transition-colors">
              <td className="py-3 px-4 font-mono font-medium text-surface-900">{m.codigo || m.id}</td>
              <td className="py-3 px-4">
                <div className="font-medium text-surface-900">{m.finca || 'Finca no vinculada'}</div>
                <div className="text-xs text-surface-500">{m.caficultor || 'Caficultor no vinculado'}</div>
              </td>
              <td className="py-3 px-4 text-surface-700">{m.variedad || 'Sin registrar'}</td>
              <td className="py-3 px-4 font-semibold text-surface-800">{m.humedad || 'Sin medición'}</td>
              <td className="py-3 px-4">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                  m.estado === 'Conforme'
                    ? 'bg-green-100 text-green-800'
                    : m.estado === 'No conforme'
                    ? 'bg-danger-50 text-danger-700'
                    : 'bg-surface-100 text-surface-700'
                }`}>
                  {m.estado}
                </span>
              </td>
            </tr>
          ))}
          {!muestras.length&&<tr><td colSpan={5} className="px-4 py-8 text-center text-surface-500">No hay análisis físicos registrados en este laboratorio.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
