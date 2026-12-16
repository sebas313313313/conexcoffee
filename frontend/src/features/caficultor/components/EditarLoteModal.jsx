import { useState } from 'react';
import { Pencil, X } from 'lucide-react';
import toast from 'react-hot-toast';
import ManejoLoteFields from './ManejoLoteFields';
import VariedadLoteFields from './VariedadLoteFields';

export default function EditarLoteModal({ isOpen, onClose, lote, variedades, onGuardar }) {
  const [loteEdicion, setLoteEdicion] = useState(lote);
  const [saving, setSaving] = useState(false);

  if (!isOpen || !loteEdicion) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!loteEdicion.nombreLote) {
      toast.error('Complete el nombre del lote');
      return;
    }

    const { id, nombreLote, numeroArboles, variedad_id, tipo_manejo } = loteEdicion;
    setSaving(true);
    try { await onGuardar({ id, nombre_identificador: nombreLote, numero_arboles: numeroArboles, variedad_id: Number(variedad_id), tipo_manejo }); onClose(); }
    catch { /* El proveedor muestra el error y conserva el formulario. */ }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 space-y-4 my-8 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-amber-50 text-brand-terracota">
              <Pencil className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-stone-900 text-base">Editar Lote</h3>
              <p className="text-xs text-stone-500">{loteEdicion.nombreLote}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-stone-700 mb-1">Nombre del Lote *</label>
            <input
              type="text"
              required
              value={loteEdicion.nombreLote}
              onChange={(e) =>
                setLoteEdicion({ ...loteEdicion, nombreLote: e.target.value })
              }
              className="w-full px-3 py-2 border border-stone-200 rounded-xl font-medium"
            />
          </div>

          <VariedadLoteFields variedades={variedades} variedadId={loteEdicion.variedad_id}
            onChange={(variedad_id) => setLoteEdicion((previous) => ({ ...previous, variedad_id }))} />

          <div>
              <label htmlFor="editar-lote-arboles" className="block font-semibold text-stone-700 mb-1">Número de árboles</label>
              <input
                id="editar-lote-arboles"
                type="number"
                min="0"
                max="2147483647"
                value={loteEdicion.numeroArboles}
                onChange={(e) =>
                  setLoteEdicion({
                    ...loteEdicion,
                    numeroArboles: parseInt(e.target.value, 10) || 0,
                  })
                }
                className="w-full px-3 py-2 border border-stone-200 rounded-xl font-mono"
              />
          </div>
          <ManejoLoteFields value={loteEdicion.tipo_manejo}
            onChange={(tipo_manejo) => setLoteEdicion((previous) => ({ ...previous, tipo_manejo }))} />

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 border border-stone-200 text-stone-600 rounded-xl hover:bg-stone-50 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-brand-terracota hover:bg-brand-terracota-dark text-white font-bold rounded-xl shadow-xs cursor-pointer"
            >
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
