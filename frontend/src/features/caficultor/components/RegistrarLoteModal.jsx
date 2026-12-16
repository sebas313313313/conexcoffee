import { useState } from 'react';
import { Leaf, X } from 'lucide-react';
import toast from 'react-hot-toast';
import ManejoLoteFields from './ManejoLoteFields';
import VariedadLoteFields from './VariedadLoteFields';

export default function RegistrarLoteModal({ isOpen, onClose, fincas, variedades, onGuardar }) {
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    fincaId: '',
    nombreLote: '',
    variedad_id: '',
    numeroArboles: '',
    tipo_manejo: '',
  });

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!formData.fincaId || !formData.nombreLote) {
      toast.error('Complete la finca y el nombre del lote');
      return;
    }

    const fincaObj = fincas.find((f) => String(f.id) === String(formData.fincaId));

    const nuevoLote = {
      fincaId: formData.fincaId,
      fincaNombre: fincaObj ? fincaObj.nombre : 'Finca Desconocida',
      nombreLote: formData.nombreLote,
      variedad_id: Number(formData.variedad_id),
      numeroArboles: parseInt(formData.numeroArboles, 10) || 0,
      tipo_manejo: formData.tipo_manejo,
    };

    setSaving(true);
    try { await onGuardar(nuevoLote); onClose(); }
    catch { /* El proveedor muestra el error y conserva el formulario. */ }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg max-h-[90dvh] overflow-y-auto w-full p-6 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-800">
              <Leaf className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-stone-900 text-base">Registrar Lote</h3>
              <p className="text-xs text-stone-500">Parámetros agronómicos de la siembra</p>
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
            <label className="block font-semibold text-stone-700 mb-1">
              Finca a la que pertenece *
            </label>
            <select
              required
              value={formData.fincaId}
              onChange={(e) =>
                setFormData({ ...formData, fincaId: e.target.value })
              }
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white font-medium"
            >
              <option value="">Seleccione una finca...</option>
              {fincas.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nombre} ({f.municipio}, {f.departamento})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-stone-700 mb-1">Nombre del Lote *</label>
            <input
              type="text"
              required
              value={formData.nombreLote}
              onChange={(e) =>
                setFormData({ ...formData, nombreLote: e.target.value })
              }
              placeholder="Ej. Lote El Roble"
              className="w-full px-3 py-2 border border-stone-200 rounded-xl font-medium"
            />
          </div>

          <VariedadLoteFields variedades={variedades} variedadId={formData.variedad_id}
            onChange={(variedad_id) => setFormData((previous) => ({ ...previous, variedad_id }))} />

          <div>
              <label htmlFor="registrar-lote-arboles" className="block font-semibold text-stone-700 mb-1">Número de árboles</label>
              <input
                id="registrar-lote-arboles"
                type="number"
                min="0"
                max="2147483647"
                value={formData.numeroArboles}
                onChange={(e) =>
                  setFormData({ ...formData, numeroArboles: e.target.value })
                }
                placeholder="3500"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl font-mono"
              />
          </div>
          <ManejoLoteFields value={formData.tipo_manejo}
            onChange={(tipo_manejo) => setFormData((previous) => ({ ...previous, tipo_manejo }))} />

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
              {saving ? 'Guardando…' : 'Guardar Lote'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
