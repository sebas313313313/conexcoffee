import FincaMapa from '@/components/data-display/FincaMapa';
import { useState } from 'react';
import { Download, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCaficultor } from '@/hooks/useCaficultor';
import { Button } from '@/components/ui';

export default function DetalleFincaModal({ isOpen, onClose, finca }) {
  const { obtenerCertificacionFinca } = useCaficultor();
  const [downloading, setDownloading] = useState(false);
  if (!isOpen || !finca) return null;

  async function downloadCertificate() {
    setDownloading(true);
    try {
      const certificate = await obtenerCertificacionFinca(finca.id);
      const url = URL.createObjectURL(certificate);
      const link = document.createElement('a');
      link.href = url;
      link.download = finca.certificacion_pdf_nombre;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('No se pudo descargar la certificación. Intenta de nuevo.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl max-h-[90vh] overflow-y-auto w-full p-6 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <h3 className="font-bold text-stone-900 text-base">Detalle de la Finca</h3>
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
            <span className="text-stone-500">Nombre:</span>
            <span className="font-bold text-stone-900">{finca.nombre}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Ubicación:</span>
            <span className="font-semibold text-stone-800">
              {finca.vereda}, {finca.municipio} ({finca.departamento})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Altura:</span>
            <span className="font-mono font-bold text-stone-900">{finca.altura} msnm</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Área total de la finca:</span>
            <span className="font-semibold text-stone-800">{finca.areaTotal} ha</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Otros Cultivos:</span>
            <span className="font-semibold text-stone-800">{finca.areaOtrosCultivos || 0} ha</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Área de conservación ambiental</span>
            <span className="font-semibold text-stone-800">{finca.areaConservacion || 0} ha</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Asociación:</span>
            <span className="font-semibold text-stone-900">{finca.asociacion || 'Independiente'}</span>
          </div>
        </div>

        <section className="space-y-2"><h4 className="text-sm font-semibold text-surface-900">Ubicación de la finca</h4><FincaMapa lat={finca.latitud} lng={finca.longitud} nombre={finca.nombre} /></section>
        {finca.historia_familiar && <section className="space-y-1">
          <h4 className="text-sm font-semibold text-surface-900">Historia breve de la finca</h4>
          <p className="whitespace-pre-wrap wrap-break-word text-sm text-surface-700">{finca.historia_familiar}</p>
        </section>}
        {finca.certificacion_pdf_nombre && <section className="space-y-2">
          <h4 className="text-sm font-semibold text-surface-900">Certificación de la finca</h4>
          <Button size="sm" variant="outline" loading={downloading} onClick={downloadCertificate}>
            <Download className="size-4 shrink-0" aria-hidden="true" /> Descargar PDF
          </Button>
          <p className="wrap-break-word text-xs text-surface-600">{finca.certificacion_pdf_nombre}</p>
        </section>}
        {(finca.imagenes?.length>0 || finca.foto_portada_url) && <section className="space-y-2">
          <h4 className="text-sm font-semibold text-surface-900">Imágenes de la finca</h4>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{(finca.imagenes?.length?finca.imagenes:[finca.foto_portada_url]).map((url,index)=><figure key={url}>
            <img src={url} alt={`Imagen ${index+1} de ${finca.nombre}`} className="h-32 w-full rounded-lg object-cover" />
            {url===finca.foto_portada_url && <figcaption className="mt-1 text-xs font-semibold text-brand-terracota">Portada</figcaption>}
          </figure>)}</div>
        </section>}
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
