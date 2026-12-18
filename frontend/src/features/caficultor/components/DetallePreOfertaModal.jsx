import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui';
import { useCaficultor } from '@/hooks/useCaficultor';
import { tiposAnalisis } from '../lib/analisisPreoferta';

export default function DetallePreOfertaModal({ isOpen, onClose, preoferta }) {
  const { consultarAnalisisAdjuntos, descargarAnalisisAdjunto } = useCaficultor();
  const [analysis, setAnalysis] = useState(null);
  const [downloading, setDownloading] = useState(null);
  const id = isOpen ? preoferta?.id : null;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    consultarAnalisisAdjuntos(id, controller.signal).then((files) => {
      if (!controller.signal.aborted) setAnalysis({ id, files });
    }).catch(() => {
      if (!controller.signal.aborted) setAnalysis({ id, error: true });
    });
    return () => controller.abort();
  }, [id, consultarAnalisisAdjuntos]);

  if (!isOpen || !preoferta) return null;
  const adjuntos = analysis?.id === id ? analysis : null;

  async function descargar({ tipo, nombre }) {
    setDownloading(tipo);
    try {
      const file = await descargarAnalisisAdjunto(id, tipo);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = nombre;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('No se pudo descargar el análisis. Intenta de nuevo.');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg max-h-[90dvh] overflow-y-auto w-full p-6 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <span className="text-xs font-mono font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
              {preoferta.codigo}
            </span>
            <h3 className="font-bold text-stone-900 text-base mt-1">
              Detalle de la Pre-Oferta
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-stone-50 p-4 rounded-xl border border-stone-100 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-stone-500">Lote Origen:</span>
            <span className="font-bold text-stone-900">{preoferta.loteNombre}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Variedad:</span>
            <span className="font-bold text-stone-900">
              {preoferta.variedad} ({preoferta.especie})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Cantidad Ofertada:</span>
            <span className="font-mono font-bold text-stone-900">
              {preoferta.cantidadKg.toLocaleString('es-CO')} Kg
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Proceso de Cosecha:</span>
            <span className="font-semibold text-stone-800">{preoferta.procesoCosecha}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Tipo de Secado:</span>
            <span className="font-medium text-stone-800">{preoferta.tipoSecado}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Sombrío:</span>
            <span className="font-medium text-stone-800">{preoferta.sombrio}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Precio Estimado por Carga:</span>
            <span className="font-mono font-bold text-stone-900">
              ${preoferta.precioEstimadoCop.toLocaleString('es-CO')} COP
            </span>
          </div>
          {preoferta.descripcion_proceso && (
            <div className="pt-2 border-t border-stone-200">
              <span className="text-stone-500 block mb-0.5 font-semibold">Descripción del proceso</span>
              <p className="whitespace-pre-wrap wrap-break-word text-stone-800">{preoferta.descripcion_proceso}</p>
            </div>
          )}
        </div>

        {adjuntos?.error && <p role="alert" className="text-sm text-danger-700">No se pudieron consultar los análisis adjuntos.</p>}
        {adjuntos?.files?.length > 0 && (
          <section aria-labelledby="preoferta-adjuntos" className="space-y-2">
            <h4 id="preoferta-adjuntos" className="text-sm font-semibold text-surface-900">Análisis adjuntos</h4>
            <ul className="space-y-2">
              {adjuntos.files.map((file) => (
                <li key={file.tipo} className="flex items-center justify-between gap-3 rounded-lg border border-surface-200 p-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-surface-900">{tiposAnalisis[file.tipo]}</p>
                    <p className="wrap-break-word text-xs text-surface-600">{file.nombre}</p>
                  </div>
                  <Button size="sm" variant="outline" loading={downloading === file.tipo} disabled={Boolean(downloading)}
                    onClick={() => descargar(file)} aria-label={`Descargar ${tiposAnalisis[file.tipo].toLowerCase()}`}>
                    <Download className="size-4" aria-hidden="true" /> Descargar
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-semibold hover:bg-black cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
