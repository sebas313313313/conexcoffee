import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Input } from '@/components/ui';
import { useCaficultor } from '@/hooks/useCaficultor';
import { PROCESOS_COSECHA, TIPOS_SECADO } from '@/lib/constants';
import { readAnalysisFiles, tiposAnalisis } from '../lib/analisisPreoferta';

export default function RegistrarPreOfertaModal({ isOpen, onClose, lotes, onGuardar }) {
  const { consultarPrecioPublicacion } = useCaficultor();
  const [saving,setSaving]=useState(false);
  const [referencia, setReferencia] = useState({ loading: true });
  const [formData, setFormData] = useState({
    loteId: lotes[0] ? String(lotes[0].id) : '',
    cantidadKg: '',
    fechaProduccion: new Date().toISOString().split('T')[0],
    tipoSecado: '',
    sombrio: 'Sí',
    procesoCosecha: 'Lavado con fermentación',
    precioEstimadoCop: null,
    descripcionProceso: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    consultarPrecioPublicacion(controller.signal).then((data) => {
      if (!controller.signal.aborted) setReferencia({ data });
    }).catch(() => {
      if (!controller.signal.aborted) setReferencia({ error: true });
    });
    return () => controller.abort();
  }, [isOpen, consultarPrecioPublicacion]);

  if (!isOpen) return null;
  const loteSel = lotes.find((l) => String(l.id) === String(formData.loteId));
  const precioReferencia = Number(referencia.data?.precio_carga_cop);
  const tieneReferencia = precioReferencia >= 0.01 && precioReferencia <= 999999999999.99;
  const precioEstimadoCop = formData.precioEstimadoCop ?? (tieneReferencia ? precioReferencia : '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if(saving)return;
    if (!loteSel || !formData.cantidadKg || !precioEstimadoCop || !formData.tipoSecado) {
      toast.error('Complete los campos requeridos (*)');
      return;
    }

    const form = new FormData(e.currentTarget);
    const nueva = {
      loteId: loteSel.id,
      loteNombre: loteSel.nombreLote,
      cantidadKg: parseFloat(formData.cantidadKg) || 0,
      fechaProduccion: formData.fechaProduccion,
      tipoSecado: formData.tipoSecado,
      sombrio: formData.sombrio,
      procesoCosecha: formData.procesoCosecha,
      precio_esperado_cop: Number(precioEstimadoCop),
      descripcion_proceso: formData.descripcionProceso.trim() || null,
      estado: 'OFERTA_DIRECTA_ASIGNADA',
    };

    setSaving(true);
    try {
      const analisis = await readAnalysisFiles(form).catch((error) => {
        toast.error(error.message);
        throw error;
      });
      await onGuardar({ ...nueva, analisis_adjuntos: analisis });
      onClose();
    }
    catch { /* El Provider informa el error y conserva el formulario. */ }
    finally {setSaving(false);}
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl max-h-[90dvh] overflow-y-auto w-full p-6 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 className="font-bold text-stone-900 text-base">Registrar Pre-Oferta</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Lote, Especie y Variedad */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="preoferta-lote" className="block font-semibold text-stone-700 mb-1">
                Seleccionar Lote *
              </label>
              <select
                id="preoferta-lote"
                required
                value={formData.loteId}
                onChange={(e) => setFormData({ ...formData, loteId: e.target.value })}
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white font-medium"
              >
                <option value="" disabled>Selecciona un lote</option>
                {lotes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nombreLote} ({l.variedad})
                  </option>
                ))}
              </select>
            </div>

            <Input id="preoferta-especie" label="Especie" value={loteSel?.especie ?? ''} readOnly className="bg-surface-50" />
            <Input id="preoferta-variedad" label="Variedad de café" value={loteSel?.variedad ?? ''} readOnly className="bg-surface-50" />
          </div>

          {/* Cantidad y Fecha de Producción */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Cantidad de Café Ofertado (Kg) *
              </label>
              <input
                type="number"
                min="1"
                required
                value={formData.cantidadKg}
                onChange={(e) => setFormData({ ...formData, cantidadKg: e.target.value })}
                placeholder="Ej. 1200"
                className="w-full px-3 py-2 border border-stone-200 rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Fecha de Producción *
              </label>
              <input
                type="date"
                required
                value={formData.fechaProduccion}
                onChange={(e) =>
                  setFormData({ ...formData, fechaProduccion: e.target.value })
                }
                className="w-full px-3 py-2 border border-stone-200 rounded-xl font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block font-semibold text-surface-700">
              Tipo de secado *
              <select required value={formData.tipoSecado}
                onChange={(e) => setFormData((previous) => ({ ...previous, tipoSecado: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-surface-200 bg-white px-3 py-2 font-normal">
                <option value="">Selecciona una opción</option>
                {Object.entries(TIPOS_SECADO).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Sombrío *
              </label>
              <select
                value={formData.sombrio}
                onChange={(e) => setFormData({ ...formData, sombrio: e.target.value })}
                className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
              >
                <option value="Sí">Sí</option>
                <option value="No">No</option>
              </select>
            </div>
          </div>

          {/* Procesos de Cosecha */}
          <div>
            <label className="block font-semibold text-stone-700 mb-1">
              Procesos de Cosecha *
            </label>
            <select
              value={formData.procesoCosecha}
              onChange={(e) => setFormData({ ...formData, procesoCosecha: e.target.value })}
              className="w-full px-3 py-2 border border-stone-200 rounded-xl bg-white"
            >
              {PROCESOS_COSECHA.map((proc) => (
                <option key={proc} value={proc}>
                  {proc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="preoferta-descripcion" className="font-semibold text-surface-700">Descripción del proceso</label>
              <span id="preoferta-descripcion-limite" className="text-surface-600">{formData.descripcionProceso.length} / 500</span>
            </div>
            <textarea id="preoferta-descripcion" aria-describedby="preoferta-descripcion-limite"
              rows={3} maxLength={500} value={formData.descripcionProceso}
              onChange={(e) => setFormData({ ...formData, descripcionProceso: e.target.value })}
              placeholder="Describe la recolección y los métodos utilizados para procesar el café."
              className="w-full resize-none rounded-xl border border-surface-200 px-3 py-2 focus:border-brand-terracota focus:outline-none" />
          </div>

          <div>
            <Input id="preoferta-precio" label="Precio estimado por carga de 125 kg (COP)" type="number"
              min="0.01" max="999999999999.99" step="0.01" required value={precioEstimadoCop}
              aria-describedby="preoferta-precio-origen" placeholder="Ej. 2450000"
              onChange={(e) => setFormData((previous) => ({ ...previous, precioEstimadoCop: e.target.value }))} />
            <p id="preoferta-precio-origen" className="mt-1 text-surface-600" aria-live="polite">
              {referencia.loading ? 'Consultando el precio de tu publicación…' : referencia.error
                ? 'No se pudo consultar el precio de la publicación. Puedes ingresarlo aquí.' : tieneReferencia
                  ? `Referencia de tu publicación de ${referencia.data.variedad}${referencia.data.convertido ? ' convertida a 125 kg' : ''}. Puedes ajustar el importe.`
                  : 'Ingresa el precio que deseas para esta preoferta.'}
            </p>
          </div>

          <fieldset className="space-y-2 rounded-xl border border-surface-200 p-4" disabled={saving}>
            <legend className="px-1 font-semibold text-surface-900">Adjuntar análisis físico o sensorial</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(tiposAnalisis).map(([tipo, label]) => (
                <label key={tipo} className="min-w-0 font-semibold text-surface-700">
                  {label}
                  <input type="file" name={tipo} accept=".pdf,.jpg,.jpeg,.png" aria-describedby="preoferta-analisis-formatos"
                    className="mt-1 block w-full text-xs font-normal file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surface-100 file:px-3 file:py-2 file:font-semibold file:text-surface-700" />
                </label>
              ))}
            </div>
            <p id="preoferta-analisis-formatos" className="text-surface-600">Opcional. PDF, JPG o PNG de hasta 3 MB por archivo.</p>
          </fieldset>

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
              {saving ? 'Guardando…' : 'Guardar preoferta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
