import { useEffect, useId, useState } from 'react';
import { ModalBase } from '@/components/modals';
import { useBroker } from '@/hooks/useBroker';
import { getErrorMessage } from '@/lib/httpErrors.js';
import { InformeLaboratorioContenido } from '@/features/empresa/components/InformeLaboratorioPreoferta';
import InspeccionCampoResumen from '@/features/empresa/components/InspeccionCampoResumen';
import { cop, usd, number, date, stateLabel } from '../lib/format';

const show = value => value == null || value === '' ? 'Sin registrar' : Array.isArray(value) ? value.join(', ') || 'Ninguna' : typeof value === 'object' ? JSON.stringify(value) : String(value);
function Values({ entries }) {
  return <dl className="grid gap-4 sm:grid-cols-2">{entries.map(([label,value]) => <div key={label}><dt className="text-xs text-surface-500">{label}</dt><dd className="mt-1 whitespace-pre-line break-words text-sm font-medium text-surface-900">{show(value)}</dd></div>)}</dl>;
}

export default function BrokerOfertaDetalleModal({ oferta, onClose }) {
  const { consultarOferta } = useBroker();
  const [response,setResponse] = useState(null), [attempt,setAttempt] = useState(0), [tab,setTab] = useState('oferta');
  const id = useId(), scope = `${oferta.id}:${attempt}`;
  const data = response?.scope === scope ? response.data : null;
  const error = response?.scope === scope ? response.error : null;
  useEffect(() => {
    const controller = new AbortController();
    consultarOferta(oferta.id,controller.signal).then(value => { if (!controller.signal.aborted) setResponse({scope,data:value}); })
      .catch(failure => { if (!controller.signal.aborted) setResponse({scope,error:getErrorMessage(failure)}); });
    return () => controller.abort();
  },[oferta.id,consultarOferta,scope]);
  const producer = data?.productor || {}, farm = data?.finca, company = data?.empresa_oferta || {}, published = data?.publicacion;
  const images = farm ? [...new Set([farm.foto_portada_url,...(Array.isArray(farm.imagenes)?farm.imagenes:[])].filter(Boolean))] : [];
  return <ModalBase isOpen onClose={onClose} title={`Ficha de café · ${oferta.codigo_preoferta}`} size="full">
    {error ? <div role="alert" className="space-y-3 text-sm text-danger-700"><p>{error}</p><button type="button" onClick={() => setAttempt(value=>value+1)} className="underline">Reintentar</button></div>
      : !data ? <p role="status" className="text-sm">Consultando la ficha actual del café…</p>
      : <div className="space-y-4">
        <div className="rounded-xl border border-surface-200 bg-surface-50 p-4"><p className="font-semibold text-surface-900">{data.flujo?.estado_flujo || stateLabel(data.estado)}</p><p className="mt-1 text-sm text-surface-600">{data.alcance==='LIBRE'?'Oferta libre':'Vinculada a tu empresa'} · Consulta de información</p></div>
        <div role="tablist" aria-label="Ficha del café" className="flex flex-wrap border-b border-surface-200">{[['oferta','Oferta'],['productor','Productor'],['finca','Finca e imágenes'],['laboratorio','Laboratorio y catación']].map(([key,label]) => <button key={key} type="button" id={`${id}-${key}`} role="tab" aria-selected={tab===key} aria-controls={`${id}-panel`} onClick={()=>setTab(key)} className={`border-b-2 px-3 py-3 text-sm font-semibold ${tab===key?'border-brand-terracota text-brand-terracota':'border-transparent text-surface-500'}`}>{label}</button>)}</div>
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} className="max-h-[60vh] space-y-5 overflow-y-auto p-1">
          {tab==='oferta' && <>
            <Values entries={[
              ['Código',data.codigo_preoferta],['Estado',data.flujo?.estado_flujo || stateLabel(data.estado)],['Variedad',data.variedad],['Especie',data.especie],
              ['Proceso',stateLabel(data.proceso)],['Secado',stateLabel(data.secado)],['Pergamino (kg)',number(data.cantidad_kg)],['Cargas',number(data.cantidad_cargas)],
              ['Recolección',date(data.fecha_recoleccion)],['Almacenamiento después del secado',date(data.fecha_almacenamiento_pos_secado)],
              ['Creación',date(data.fecha_creacion)],['Modalidad',data.tipo_modalidad],['Precio esperado registrado (COP)',cop(data.precio_esperado_cop)],
              ['SCA final',data.laboratorio?.catadores_total>0 && data.laboratorio.catadores_completados===data.laboratorio.catadores_total ? number(data.laboratorio.resultado_catacion) : 'Pendiente de resultado completo'],
            ]} />
            <section className="space-y-3 rounded-xl border border-surface-200 p-4"><h3 className="font-semibold">Condiciones de venta</h3>{published ? <Values entries={[
              ['Precio por kilo (USD)',usd(published.precio_kg_usd)],['Precio por kilo (COP)',cop(published.precio_kg_cop)],
              ['TRM aplicada',number(published.trm_cop)],['Fecha TRM',date(published.fecha_trm)],['Empaque (kg por saco)',number(published.empaque_kg ?? published.empaque_publicado_kg)],
              ['Sacos disponibles',number(published.sacos_disponibles)],['Instrucciones de empaque',published.instrucciones_empaque],
            ]} /> : <p className="text-sm text-surface-600">Esta preoferta todavía no tiene una publicación de venta habilitada. El precio esperado del productor no es el precio final de venta.</p>}</section>
            <section className="space-y-3 rounded-xl border border-surface-200 p-4"><h3 className="font-semibold">Empresa de contacto</h3><Values entries={[
              ['Empresa',company.nombre],['Teléfono',company.telefono],['Correo',company.correo],
            ]} /></section>
            <InspeccionCampoResumen inspeccion={data.inspeccion} />
          </>}
          {tab==='productor' && <Values entries={[
            ['Productor',[producer.nombres,producer.apellidos].filter(Boolean).join(' ')],['Tipo de documento',producer.tipo_documento],['Número de documento',producer.numero_documento],
            ['Teléfono',producer.telefono_movil],['Correo',producer.correo_electronico],['Dirección',producer.direccion],['Departamento de residencia',producer.departamento],
            ['Municipio de residencia',producer.municipio],['Empresa vinculada al productor',producer.empresa_nombre],['Verificación',producer.estado_verificacion],
          ]} />}
          {tab==='finca' && (farm ? <>
            <Values entries={[
              ['Finca',farm.nombre_finca],['Departamento',farm.departamento],['Municipio',farm.municipio],['Vereda',farm.vereda],['Altitud (msnm)',number(farm.altitud_msnm)],
              ['Latitud',farm.latitud],['Longitud',farm.longitud],['Área total (ha)',number(farm.area_total_hectareas)],['Café (ha)',number(farm.area_cafe_hectareas)],
              ['Otros cultivos (ha)',number(farm.area_otros_cultivos_hectareas)],['Conservación (ha)',number(farm.area_protegida_hectareas)],['Manejo',stateLabel(farm.tipo_manejo)],
              ['Historia familiar',farm.historia_familiar],['Certificaciones',farm.certificaciones],
            ]} />
            {images.length ? <div className="grid gap-3 sm:grid-cols-2">{images.map((url,index)=><figure key={url}><img src={url} alt={`Imagen ${index+1} de ${farm.nombre_finca}`} loading="lazy" className="max-h-72 w-full rounded-xl object-contain" />{url===farm.foto_portada_url && <figcaption className="mt-1 text-xs font-semibold text-brand-terracota">Portada</figcaption>}</figure>)}</div> : <p className="text-sm text-surface-500">No hay imágenes de finca registradas.</p>}
          </> : <p className="text-sm text-surface-500">No hay finca vinculada disponible.</p>)}
          {tab==='laboratorio' && (data.laboratorio ? <InformeLaboratorioContenido result={data.laboratorio} /> : <p className="text-sm text-surface-500">Sin resultados registrados.</p>)}
        </div>
        <div className="flex justify-end border-t border-surface-200 pt-4"><button type="button" onClick={onClose} className="rounded-xl border border-surface-200 px-4 py-2 text-sm font-semibold">Cerrar</button></div>
      </div>}
  </ModalBase>;
}
