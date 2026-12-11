import { useState } from 'react';
import { ModalBase } from '@/components/modals';
import { InformeLaboratorioPanel } from './InformeLaboratorioPreoferta';
import ConfiguracionPublicacionFields from './ConfiguracionPublicacionFields';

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
  const [configuracion, setConfiguracion] = useState({ precioCop: '', empaqueKg: '', instrucciones: '', trm: null });
  const [informe, setInforme] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const configurada = Number(informe?.cantidad_kg_configurada) > 0 && configuracion.trm?.tasa > 0 && Number(configuracion.precioCop) > 0
    && [25,35,70].includes(Number(informe?.empaque_trilla || configuracion.empaqueKg))
    && Math.round(Number(configuracion.precioCop) / configuracion.trm.tasa * 100) > 0;
  const guardar = async (event) => {
    event.preventDefault();
    if (guardando || !informe?.puede_decidir || (decision === 'PUBLICAR' && !configurada)) return;
    setGuardando(true);
    try { await onSave(preoferta.id, decision, motivo, decision === 'PUBLICAR' ? {
      precio_kg_cop: Number(configuracion.precioCop), empaque_kg: Number(informe?.empaque_trilla || configuracion.empaqueKg),
      instrucciones_empaque: configuracion.instrucciones, trm_cop: configuracion.trm.tasa, fecha_trm: configuracion.trm.fecha,
    } : undefined); onClose(); }
    catch { /* Conservar la decisión para reintentar si falla el guardado. */ }
    finally { setGuardando(false); }
  };
  return <ModalBase isOpen onClose={() => { if (!guardando) onClose(); }} title={`${decision === 'PUBLICAR' ? 'Publicar como oferta' : 'No publicar'} · ${preoferta.codigo}`} size="full">
    <form onSubmit={guardar} className="max-h-[75vh] overflow-y-auto space-y-4 p-1">
      <InformeLaboratorioPanel preofertaId={preoferta.id} onLoaded={setInforme} />
      {informe && !informe.puede_decidir && <p className="text-sm text-danger-700">La preoferta todavía no permite una decisión de publicación. Revisa el estado de sus resultados.</p>}
      {decision === 'PUBLICAR' && <ConfiguracionPublicacionFields oferta={{ ...preoferta, ...informe }} value={configuracion} onChange={setConfiguracion} disabled={guardando} />}
      <label className="block text-sm font-semibold">Motivo de la decisión
        <textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="mt-2 w-full rounded-xl border border-surface-200 px-3 py-2" />
      </label>
      <div className="flex justify-end gap-3">
        <button type="button" disabled={guardando} onClick={onClose} className="rounded-xl border border-surface-200 px-4 py-2">Cancelar</button>
        <button type="submit" disabled={guardando || !informe?.puede_decidir || (decision === 'PUBLICAR' && !configurada)} className="rounded-xl bg-brand-terracota px-4 py-2 text-white disabled:opacity-50">{guardando ? 'Guardando…' : decision === 'PUBLICAR' ? 'Confirmar y publicar oferta' : 'Confirmar decisión'}</button>
      </div>
    </form>
  </ModalBase>;
}
