import { useState } from 'react';
import { ModalBase } from '@/components/modals';

export function AsignarLaboratorioPreofertaModal({ preoferta, laboratorios, onClose, onSave }) {
  const [laboratorioId, setLaboratorioId] = useState(preoferta.laboratorio_asignado_id || '');
  const [guardando, setGuardando] = useState(false);
  const guardar = async (event) => {
    event.preventDefault();
    if (!laboratorioId || guardando) return;
    setGuardando(true);
    try { await onSave(preoferta.id, laboratorioId); onClose(); }
    catch { /* El Provider informa el error y permite reintentar. */ }
    finally { setGuardando(false); }
  };
  return <ModalBase isOpen onClose={() => { if (!guardando) onClose(); }} title={`Asignar laboratorio · ${preoferta.codigo}`}>
    <form onSubmit={guardar} className="space-y-4">
      <p className="text-sm text-surface-600">El laboratorio recibirá esta preoferta para registrar el análisis físico y asignar los catadores.</p>
      <label className="block text-sm font-semibold">Laboratorio *
        <select required value={laboratorioId} onChange={(e) => setLaboratorioId(e.target.value)}
          className="mt-2 w-full rounded-xl border border-surface-200 bg-white px-3 py-2">
          <option value="">Seleccionar laboratorio</option>
          {laboratorios.filter((lab) => lab.activo).map((lab) => <option key={lab.id} value={lab.id}>{lab.nombre_laboratorio || lab.nombre}</option>)}
        </select>
      </label>
      <div className="flex justify-end gap-3">
        <button type="button" disabled={guardando} onClick={onClose} className="rounded-xl border border-surface-200 px-4 py-2">Cancelar</button>
        <button type="submit" disabled={guardando || !laboratorioId} className="rounded-xl bg-brand-terracota px-4 py-2 text-white disabled:opacity-50">{guardando ? 'Asignando…' : 'Asignar laboratorio'}</button>
      </div>
    </form>
  </ModalBase>;
}

export function DecisionCompraPreofertaModal({ preoferta, decision, onClose, onSave }) {
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardar = async (event) => {
    event.preventDefault();
    if (guardando) return;
    setGuardando(true);
    try { await onSave(preoferta.id, decision, motivo); onClose(); }
    catch { /* Conservar la decisión para reintentar si falla el guardado. */ }
    finally { setGuardando(false); }
  };
  return <ModalBase isOpen onClose={() => { if (!guardando) onClose(); }} title={`${decision === 'COMPRAR' ? 'Comprar' : 'No comprar'} · ${preoferta.codigo}`}>
    <form onSubmit={guardar} className="space-y-4">
      <div className="rounded-xl bg-surface-50 p-4 text-sm space-y-2">
        <p>Análisis físico: <strong>{preoferta.analisis_fisico_conforme ? 'Conforme' : 'No conforme'}</strong></p>
        <p>Cataciones recibidas: <strong>{preoferta.catadores_completados}/{preoferta.catadores_total}</strong></p>
        <p>Promedio SCA: <strong>{preoferta.resultado_catacion == null ? 'Pendiente' : Number(preoferta.resultado_catacion).toFixed(2)}</strong></p>
        <p className="whitespace-pre-line">{preoferta.conclusiones_catacion || 'Sin conclusiones adicionales'}</p>
      </div>
      <label className="block text-sm font-semibold">Motivo de la decisión
        <textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="mt-2 w-full rounded-xl border border-surface-200 px-3 py-2" />
      </label>
      <div className="flex justify-end gap-3">
        <button type="button" disabled={guardando} onClick={onClose} className="rounded-xl border border-surface-200 px-4 py-2">Cancelar</button>
        <button type="submit" disabled={guardando} className="rounded-xl bg-brand-terracota px-4 py-2 text-white disabled:opacity-50">{guardando ? 'Guardando…' : 'Confirmar decisión'}</button>
      </div>
    </form>
  </ModalBase>;
}
