import { useEffect,useId,useState } from 'react';
import { ModalBase } from '@/components/modals';
import { useEmpresa } from '@/hooks/useEmpresa';
import { getErrorMessage } from '@/lib/axios';
import InspeccionCampoResumen from './InspeccionCampoResumen';

const show=value=>value==null || value===''?'Sin registrar':String(value);
const number=value=>value==null || value===''?'Sin registrar':Number(value).toLocaleString('es-CO');
const date=value=>!value || !Number.isFinite(Date.parse(value))?'Sin registrar':new Date(value.length===10?`${value}T12:00:00Z`:value).toLocaleString('es-CO',{timeZone:'America/Bogota',...(value.length===10?{dateStyle:'medium'}:{dateStyle:'medium',timeStyle:'short'})});
function Values({entries}){return <dl className="grid gap-4 sm:grid-cols-2">{entries.map(([label,value])=><div key={label}><dt className="text-xs text-surface-500">{label}</dt><dd className="mt-1 break-words whitespace-pre-line text-sm font-medium text-surface-900">{show(value)}</dd></div>)}</dl>;}

export default function DetallePreofertaEmpresaModal({preoferta,onClose,onAssign,onPublish,onReject,onResults}){
 const {consultarDetallePreoferta}=useEmpresa();
 const [response,setResponse]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[tab,setTab]=useState('preoferta');
 const scope=useId();
 useEffect(()=>{
  const controller=new AbortController();
  consultarDetallePreoferta(preoferta.id,controller.signal).then(setResponse).catch(failure=>{if(!controller.signal.aborted)setError(getErrorMessage(failure));});
  return ()=>controller.abort();
 },[preoferta.id,consultarDetallePreoferta,retry]);
 const data=response,producer=data?.productor || {},farm=data?.finca,flow=data?.flujo || {};
 const item=data?{...preoferta,...data,...flow,codigo:data.codigo_preoferta,estadoFlujo:flow.estado_flujo,
  puedeAsignarTecnico:flow.puede_asignar_tecnico,puedeDecidir:flow.puede_decidir,
  finca:{...farm,nombre:farm?.nombre_finca || 'Sin registrar'}}:null;
 const images=farm?[...new Set([...(farm.imagenes || []),...(farm.foto_portada_url?[farm.foto_portada_url]:[])])]:[];
 const act=callback=>{onClose();callback?.(item);};
 return <ModalBase isOpen onClose={onClose} title={`Detalle de preoferta · ${preoferta.codigo}`} size="full">
  {error?<div role="alert" className="space-y-2 text-sm text-danger-700"><p>{error}</p><button type="button" className="underline" onClick={()=>{setError('');setResponse(null);setRetry(n=>n+1);}}>Reintentar</button></div>
   :!data?<p role="status">Consultando los datos actuales de la preoferta…</p>:<div className="space-y-5">
    <div className="rounded-lg border border-surface-200 bg-surface-50 p-3 text-sm">
     <p className="font-semibold text-surface-900">{flow.estado_flujo}</p>
     {flow.evaluacion_fisica_id && <button type="button" onClick={()=>act(onResults)} className="mt-1 font-semibold text-brand-terracota underline">Ver resultados de laboratorio</button>}
     <p className="mt-1 text-xs text-surface-500">Datos actuales del productor y de la finca vinculados a esta preoferta.</p>
    </div>
    <div role="tablist" aria-label="Detalle de la preoferta" className="flex border-b border-surface-200">{[['preoferta','Preoferta'],['caficultor','Caficultor'],['finca','Finca']].map(([id,label])=><button type="button" role="tab" key={id} id={`${scope}-${id}`} aria-controls={`${scope}-panel`} aria-selected={tab===id} onClick={()=>setTab(id)} className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab===id?'border-brand-terracota text-brand-terracota':'border-transparent text-surface-500'}`}>{label}</button>)}</div>
    <div role="tabpanel" id={`${scope}-panel`} aria-labelledby={`${scope}-${tab}`} className="max-h-[55vh] space-y-4 overflow-y-auto p-1">
     {tab==='preoferta' && <InspeccionCampoResumen inspeccion={data.inspeccion} />}
     {tab==='preoferta' && <Values entries={[
      ['Código',data.codigo_preoferta],['Fecha de creación',date(data.fecha_creacion)],['Variedad',data.variedad],['Especie',data.especie],
      ['Proceso',data.proceso?.replaceAll('_',' ')],['Secado',data.secado?.replaceAll('_',' ')],['Cantidad (kg)',number(data.cantidad_kg)],
      ['Cargas',number(data.cantidad_cargas)],['Fecha de recolección',date(data.fecha_recoleccion)],['Almacenamiento después del secado',date(data.fecha_almacenamiento_pos_secado)],
      ['Precio esperado registrado (COP)',number(data.precio_esperado_cop)],['Modalidad',data.tipo_modalidad],
     ]} />}
     {tab==='caficultor' && <Values entries={[
      ['Productor',[producer.nombres,producer.apellidos].filter(Boolean).join(' ')],['Tipo de documento',producer.tipo_documento],['Número de documento',producer.numero_documento],
      ['Teléfono',producer.telefono_movil],['Correo electrónico de la cuenta',producer.correo_electronico],['Dirección de contacto',producer.direccion],
      ['Departamento de residencia',producer.departamento],['Municipio de residencia',producer.municipio],['Empresa vinculada al productor',producer.empresa_nombre],
      ['Estado de verificación',producer.estado_verificacion],
     ]} />}
     {tab==='finca' && (farm?<>
      <Values entries={[
       ['Finca',farm.nombre_finca],['Departamento de la finca',farm.departamento],['Municipio de la finca',farm.municipio],['Vereda',farm.vereda],
       ['Altura (msnm)',number(farm.altitud_msnm)],['Latitud',farm.latitud],['Longitud',farm.longitud],['Área total (ha)',number(farm.area_total_hectareas)],
       ['Café sembrado (ha)',number(farm.area_cafe_hectareas)],['Otros cultivos (ha)',number(farm.area_otros_cultivos_hectareas)],
       ['Conservación (ha)',number(farm.area_protegida_hectareas)],['Tipo de manejo',farm.tipo_manejo?.replaceAll('_',' ')],['Historia familiar',farm.historia_familiar],
      ]} />
      {images.length>0 && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{images.map((url,index)=><figure key={url}><img src={url} alt={`Imagen ${index+1} de ${farm.nombre_finca}`} className="h-36 w-full rounded-lg object-cover" />{url===farm.foto_portada_url && <figcaption className="text-xs font-semibold text-brand-terracota">Portada</figcaption>}</figure>)}</div>}
     </>:<p className="text-sm text-surface-500">No hay una finca vinculada disponible.</p>)}
    </div>
    <div className="flex flex-wrap justify-end gap-3 border-t border-surface-200 pt-4">
     {flow.puede_asignar_tecnico && <button type="button" onClick={()=>act(onAssign)} className="rounded-lg border border-surface-300 px-3 py-2 text-sm">Asignar AT</button>}
     {flow.puede_decidir && <><button type="button" onClick={()=>act(onPublish)} className="rounded-lg bg-brand-terracota px-3 py-2 text-sm font-semibold text-white">Publicar como oferta</button><button type="button" onClick={()=>act(onReject)} className="rounded-lg border border-surface-200 px-3 py-2 text-sm text-danger-700">No publicar</button></>}
     <button type="button" onClick={onClose} className="rounded-lg border border-surface-300 px-3 py-2 text-sm">Cerrar</button>
    </div>
   </div>}
 </ModalBase>;
}
