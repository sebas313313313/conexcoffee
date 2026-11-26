import { useState } from 'react';
import ModalBase from '@/components/modals/ModalBase';
import { Button } from '@/components/ui';
import { Search, UserCheck, Shield, Users } from 'lucide-react';
import { getErrorMessage } from '@/lib/axios';

export default function AsignarCatadorModal({ isOpen, onClose, analisis, catadores = [], onAsignar }) {
  const asignados = analisis?.catador_ids || [];
  const [seleccionados, setSeleccionados] = useState(() => catadores.filter((c) => asignados.includes(c.id)).map((c) => c.id));
  const [busqueda, setBusqueda] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const termino = busqueda.trim().toLocaleLowerCase('es');
  const visibles = catadores.filter((c) => [c.nombres, c.apellidos, c.certificadoQ].filter(Boolean).join(' ').toLocaleLowerCase('es').includes(termino));
  const nuevos = seleccionados.filter((id) => !asignados.includes(id));
  const cerrar = () => { if (!guardando) onClose(); };
  const seleccionar = (id, checked) => {
    setError('');
    setSeleccionados((prev) => checked ? [...prev, id] : prev.filter((item) => item !== id));
  };
  const guardar = async (event) => {
    event.preventDefault();
    if (guardando || !nuevos.length) return;
    setGuardando(true);
    setError('');
    try {
      await onAsignar(analisis, seleccionados);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudieron asignar los catadores. Intenta de nuevo.'));
    } finally { setGuardando(false); }
  };

  return <ModalBase isOpen={isOpen} onClose={cerrar} title={`Asignar catadores · ${analisis?.codigo || ''}`} size="lg">
    <form onSubmit={guardar} className="space-y-4">
      <div className="flex gap-2 rounded-xl border border-surface-200 bg-brand-tint p-3 text-sm text-surface-700">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-brand-terracota" />
        <p>Marca uno o varios catadores. Cada uno recibirá la sesión en su panel; la empresa podrá decidir cuando todos entreguen su resultado.</p>
      </div>
      <label className="block text-sm font-semibold text-surface-800">Buscar catador
        <span className="relative mt-2 block">
          <Search className="absolute left-3 top-3 h-4 w-4 text-surface-400" aria-hidden="true" />
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} disabled={guardando}
            placeholder="Nombre, apellido o certificado" className="w-full rounded-xl border border-surface-200 py-2.5 pl-9 pr-3 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-brand-terracota/30" />
        </span>
      </label>
      <fieldset disabled={guardando} className="space-y-2">
        <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-surface-800"><Users className="h-4 w-4" />Catadores activos del laboratorio</legend>
        <div className="max-h-72 space-y-2 overflow-y-auto p-1">
          {visibles.map((catador) => {
            const checked = seleccionados.includes(catador.id);
            const asignado = asignados.includes(catador.id);
            return <label key={catador.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${checked ? 'border-brand-terracota bg-brand-tint' : 'border-surface-200 bg-white hover:bg-surface-50'}`}>
              <input type="checkbox" checked={checked} disabled={asignado || (!checked && seleccionados.length >= 20)}
                onChange={(e) => seleccionar(catador.id, e.target.checked)} className="h-4 w-4 shrink-0 accent-brand-terracota" />
              <span className="min-w-0 flex-1"><span className="block font-semibold text-surface-900">{catador.nombres} {catador.apellidos}</span>
                <span className="block text-xs text-surface-500">{catador.certificadoQ || 'Sin certificado registrado'}</span></span>
              {asignado && <span className="text-xs font-semibold text-brand-terracota">Ya asignado</span>}
            </label>;
          })}
          {!catadores.length && <p className="rounded-xl border border-surface-200 p-4 text-sm text-surface-600">No hay catadores activos vinculados a este laboratorio. Registra o vincula un catador en Catadores y actualiza el listado.</p>}
          {catadores.length > 0 && !visibles.length && <p className="p-4 text-sm text-surface-500">No hay coincidencias con esa búsqueda.</p>}
        </div>
      </fieldset>
      <p aria-live="polite" className="text-sm text-surface-600">{seleccionados.length} seleccionado(s){asignados.length > 0 && ` · ${nuevos.length} nuevo(s)`}. Máximo 20 por asignación.</p>
      {error && <p role="alert" className="rounded-xl bg-danger-50 p-3 text-sm text-danger-700">{error}</p>}
      <div className="flex justify-end gap-3 border-t border-surface-200 pt-4">
        <Button type="button" variant="outline" disabled={guardando} onClick={cerrar}>Cancelar</Button>
        <Button type="submit" loading={guardando} disabled={!nuevos.length}>
          <UserCheck className="h-4 w-4" />{asignados.length ? 'Agregar catadores' : 'Asignar catadores'}
        </Button>
      </div>
    </form>
  </ModalBase>;
}
