import FincaMapa from '@/components/data-display/FincaMapa';
import { useEffect, useId, useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { ModalBase } from '@/components/modals';
import { Button } from '@/components/ui';
import { useEmpresa } from '@/hooks/useEmpresa';
import { getErrorMessage } from '@/lib/httpErrors.js';
import GaleriaPreoferta from './GaleriaPreoferta';
import InspeccionCampoResumen from './InspeccionCampoResumen';

const tabs = [['preoferta', 'Preoferta'], ['caficultor', 'Caficultor'], ['finca', 'Finca']];
const photoLabels = ['Cultivo', 'Finca de la publicación', 'Almacenamiento'];
const documentLabels = { finca: 'Certificación de la finca', fisico: 'Análisis físico', sensorial: 'Análisis sensorial' };
const show = (value) => value == null || value === '' ? 'Sin registrar' : String(value);
const number = (value) => value == null || value === '' ? 'Sin registrar' : Number(value).toLocaleString('es-CO');
const date = (value) => !value || !Number.isFinite(Date.parse(value)) ? 'Sin registrar' : new Date(
  value.length === 10 ? `${value}T12:00:00Z` : value,
).toLocaleString('es-CO', { timeZone: 'America/Bogota', ...(value.length === 10 ? { dateStyle: 'medium' } : { dateStyle: 'medium', timeStyle: 'short' }) });

function Values({ entries }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {entries.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-surface-500">{label}</dt>
          <dd className="mt-1 whitespace-pre-line wrap-break-word text-sm font-medium text-surface-900">{show(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Documentos({ title, documents, downloading, onDownload }) {
  if (!documents.length) return null;
  return (
    <section className="space-y-2" aria-label={title}>
      <h3 className="text-sm font-semibold text-surface-900">{title}</h3>
      <ul className="space-y-2">
        {documents.map((doc) => (
          <li key={doc.tipo} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-200 px-3 py-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-surface-900">{documentLabels[doc.tipo]}</p>
              <p className="wrap-break-word text-xs text-surface-600">{doc.nombre}</p>
            </div>
            <Button variant="outline" size="sm" loading={downloading === doc.tipo} disabled={Boolean(downloading)}
              onClick={() => onDownload(doc)} aria-label={`Descargar ${documentLabels[doc.tipo]}`}>
              <Download className="size-4" aria-hidden="true" /> Descargar
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function DetallePreofertaEmpresaModal({ preoferta, onClose, onAssign, onPublish, onReject, onResults }) {
  const { consultarDetallePreoferta, descargarDocumentoPreoferta } = useEmpresa();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [tab, setTab] = useState('preoferta');
  const [downloading, setDownloading] = useState(null);
  const scope = useId();

  useEffect(() => {
    const controller = new AbortController();
    consultarDetallePreoferta(preoferta.id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setData(result);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(getErrorMessage(failure));
    });
    return () => controller.abort();
  }, [preoferta.id, consultarDetallePreoferta, retry]);

  const producer = data?.productor || {};
  const farm = data?.finca;
  const flow = data?.flujo || {};
  const publication = data?.publicacion_origen;
  const publicationPhotos = (Array.isArray(publication?.imagenes) ? publication.imagenes : []).map((path, index) => ({
    path, label: (publication.clasificadas && photoLabels[index]) || `Foto ${index + 1}`,
  }));
  const farmPhotos = [...new Set([farm?.foto_portada_url, ...(Array.isArray(farm?.imagenes) ? farm.imagenes : [])].filter(Boolean))]
    .map((path, index) => ({ path, label: path === farm.foto_portada_url ? 'Portada de la finca' : `Foto ${index + 1} de la finca` }));
  const farmDocuments = data?.certificacion_pdf_nombre ? [{ tipo: 'finca', nombre: data.certificacion_pdf_nombre }] : [];

  function act(callback) {
    onClose();
    callback?.({
      ...preoferta, ...data, ...flow, codigo: data.codigo_preoferta, estadoFlujo: flow.estado_flujo,
      puedeAsignarTecnico: flow.puede_asignar_tecnico, puedeDecidir: flow.puede_decidir,
      finca: { ...farm, nombre: farm?.nombre_finca || 'Sin registrar' },
    });
  }

  async function download({ tipo, nombre }) {
    setDownloading(tipo);
    try {
      const file = await descargarDocumentoPreoferta(preoferta.id, tipo);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = nombre;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('No se pudo descargar el documento. Intenta de nuevo.');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <ModalBase isOpen onClose={onClose} title={`Detalle de preoferta · ${preoferta.codigo}`} size="full">
      {error ? (
        <div role="alert" className="space-y-2 text-sm text-danger-700">
          <p>{error}</p>
          <Button size="sm" variant="outline" onClick={() => { setError(''); setData(null); setRetry((value) => value + 1); }}>Reintentar</Button>
        </div>
      ) : !data ? <p role="status">Consultando la preoferta…</p> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-200 bg-surface-50 p-3 text-sm">
            <p className="font-semibold text-surface-900">{flow.estado_flujo}</p>
            {flow.evaluacion_fisica_id && <Button size="sm" variant="outline" onClick={() => act(onResults)}>Ver resultados de laboratorio</Button>}
          </div>
          <div role="tablist" aria-label="Detalle de la preoferta" className="flex border-b border-surface-200">
            {tabs.map(([id, label]) => (
              <button type="button" role="tab" key={id} id={`${scope}-${id}`} aria-controls={`${scope}-panel`}
                aria-selected={tab === id} onClick={() => setTab(id)}
                className={`cursor-pointer border-b-2 px-3 py-3 text-sm font-semibold sm:px-4 ${tab === id ? 'border-brand-terracota text-brand-terracota' : 'border-transparent text-surface-500'}`}>
                {label}
              </button>
            ))}
          </div>
          <div key={tab} role="tabpanel" id={`${scope}-panel`} aria-labelledby={`${scope}-${tab}`} className="max-h-[55dvh] space-y-5 overflow-y-auto p-1">
            {tab === 'preoferta' && (
              <>
                <Values entries={[
                  ['Código', data.codigo_preoferta], ['Fecha de creación', date(data.fecha_creacion)],
                  ['Variedad', data.variedad], ['Especie', data.especie],
                  ['Proceso', data.proceso?.replaceAll('_', ' ')], ['Secado', data.secado?.replaceAll('_', ' ')],
                  ['Cantidad (kg)', number(data.cantidad_kg)], ['Cargas', number(data.cantidad_cargas)],
                  ['Fecha de recolección', date(data.fecha_recoleccion)], ['Almacenamiento después del secado', date(data.fecha_almacenamiento_pos_secado)],
                  ['Precio esperado registrado (COP)', number(data.precio_esperado_cop)], ['Modalidad', data.tipo_modalidad],
                ]} />
                {data.descripcion_proceso && (
                  <section aria-label="Descripción del proceso">
                    <h3 className="mb-1 text-sm font-semibold text-surface-900">Descripción del proceso</h3>
                    <p className="whitespace-pre-wrap wrap-break-word text-sm text-surface-700">{data.descripcion_proceso}</p>
                  </section>
                )}
                {publicationPhotos.length > 0 && (
                  <Button size="sm" variant="outline" onClick={() => { setTab('caficultor'); document.getElementById(`${scope}-caficultor`)?.focus(); }}>
                    Ver fotos de la publicación
                  </Button>
                )}
                <Documentos title="Análisis adjuntos del caficultor" documents={data.analisis_adjuntos ?? []} downloading={downloading} onDownload={download} />
                <InspeccionCampoResumen inspeccion={data.inspeccion} />
              </>
            )}
            {tab === 'caficultor' && (
              <>
                <Values entries={[
                  ['Productor', [producer.nombres, producer.apellidos].filter(Boolean).join(' ')],
                  ['Tipo de documento', producer.tipo_documento], ['Número de documento', producer.numero_documento],
                  ['Teléfono', producer.telefono_movil], ['Correo electrónico', producer.correo_electronico],
                  ['Dirección de contacto', producer.direccion], ['Departamento de residencia', producer.departamento],
                  ['Municipio de residencia', producer.municipio], ['Empresa vinculada al productor', producer.empresa_nombre],
                  ['Estado de verificación', producer.estado_verificacion],
                ]} />
                <GaleriaPreoferta title="Fotos de la publicación original"
                  description={publication && `${publication.variedad} · Publicada el ${date(publication.publicada_en)}`}
                  photos={publicationPhotos} />
              </>
            )}
            {tab === 'finca' && (farm ? (
              <>
                <Values entries={[
                  ['Finca', farm.nombre_finca], ['Departamento de la finca', farm.departamento], ['Municipio de la finca', farm.municipio],
                  ['Vereda', farm.vereda], ['Altura (msnm)', number(farm.altitud_msnm)], ['Latitud', farm.latitud], ['Longitud', farm.longitud],
                  ['Área total (ha)', number(farm.area_total_hectareas)], ['Café sembrado (ha)', number(farm.area_cafe_hectareas)],
                  ['Otros cultivos (ha)', number(farm.area_otros_cultivos_hectareas)],
                  ['Área de conservación ambiental (ha)', number(farm.area_protegida_hectareas)],
                  ['Tipo de manejo', farm.tipo_manejo?.replaceAll('_', ' ')], ['Historia familiar', farm.historia_familiar],
                ]} />
                <FincaMapa lat={farm.latitud} lng={farm.longitud} nombre={farm.nombre_finca} />
                <GaleriaPreoferta title="Fotos registradas de la finca" photos={farmPhotos} />
                <Documentos title="Certificación" documents={farmDocuments} downloading={downloading} onDownload={download} />
              </>
            ) : <p className="text-sm text-surface-600">No hay una finca vinculada disponible.</p>)}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 pt-4">
            {flow.puede_asignar_tecnico && <Button size="sm" variant="outline" onClick={() => act(onAssign)}>Asignar AT</Button>}
            {flow.puede_decidir && (
              <>
                <Button size="sm" onClick={() => act(onPublish)}>Publicar como oferta</Button>
                <Button size="sm" variant="danger" onClick={() => act(onReject)}>No publicar</Button>
              </>
            )}
            <Button size="sm" variant="outline" onClick={onClose}>Cerrar</Button>
          </div>
        </div>
      )}
    </ModalBase>
  );
}
