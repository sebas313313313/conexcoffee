import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui';
import { ModalBase } from '@/components/modals';
import { getErrorMessage } from '@/lib/httpErrors.js';
import { useBroker } from '@/hooks/useBroker';
import BrokerAsistenteForm from './BrokerAsistenteForm';
import { TIPOS_EVENTO, ESTADOS_ASISTENTE, fechaEvento, estadoEvento, inscripcionAbierta } from '../lib/eventos';
import { useEventClock } from '../hooks/useEventClock';

export default function BrokerEventoDetalle({id,onClose}) {
  const {consultarEvento,registrarAsistenteEvento,actualizarAsistenciaEvento,cerrarEvento}=useBroker();
  const now=useEventClock();
  const [evento,setEvento]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [version,setVersion]=useState(0),[saving,setSaving]=useState(false),[cierre,setCierre]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    consultarEvento(id,controller.signal).then(data=>{if(!controller.signal.aborted){setEvento(data);setLoading(false);}})
      .catch(err=>{if(!controller.signal.aborted){setError(getErrorMessage(err));setLoading(false);}});
    return ()=>controller.abort();
  },[id,consultarEvento,version]);
  const guardar=async(action,message)=>{
    if(saving)return false;setSaving(true);setError('');
    let saved=false;
    try {await action();saved=true;setEvento(await consultarEvento(id));setCierre(null);toast.success(message);return true;}
    catch(err){setError(saved?'El cambio quedó guardado, pero no se pudo actualizar el detalle. Actualiza la actividad para consultarlo.':getErrorMessage(err));return saved;}
    finally{setSaving(false);}
  };
  const participantes=evento?.asistentes.filter(item=>item.estado!=='RETIRADO').length??0;
  const cerrado=evento?.estado!=='PROGRAMADO';
  return <ModalBase isOpen onClose={()=>{if(!saving)onClose();}} title={evento?.titulo||'Detalle de actividad'} size="full">
    <div className="space-y-4">
      {loading && <p role="status">Cargando actividad…</p>}
      {error && <div role="alert" className="rounded-lg bg-danger-50 p-3 text-sm text-danger-700">{error}</div>}
      {!evento && !loading && <Button variant="outline" onClick={()=>{setLoading(true);setError('');setVersion(v=>v+1);}}>Reintentar</Button>}
      {evento && <>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-brand-terracota">{TIPOS_EVENTO[evento.tipo]} · {estadoEvento(evento,now)}</p>
          <Button size="sm" variant="outline" disabled={saving} onClick={()=>{setError('');setVersion(v=>v+1);}}>Actualizar actividad</Button></div>
        <p className="whitespace-pre-line text-sm">{evento.descripcion||'Sin descripción adicional.'}</p>
        <p className="text-sm">{evento.lugar} · {[evento.direccion,evento.ciudad,evento.pais].join(', ')}</p>
        <p className="text-sm">{fechaEvento(evento.fecha_inicio)} — {fechaEvento(evento.fecha_fin)} · Horario de Colombia</p>
        <div className="rounded-lg bg-surface-50 p-3 text-sm"><strong>{participantes}</strong> participantes · {evento.cupo==null?'Sin límite de cupo':`${evento.cupo} cupos en total`} · <strong>{evento.asistentes.filter(item=>item.estado==='ASISTIO').length}</strong> asistieron</div>
        {inscripcionAbierta(evento,now) && (evento.cupo==null || participantes<evento.cupo)
          ? <BrokerAsistenteForm saving={saving} onSave={payload=>guardar(()=>registrarAsistenteEvento(id,payload),'Asistente registrado')} />
          : <p className="text-sm text-surface-600">{!inscripcionAbierta(evento,now)?'Las inscripciones están cerradas.':'Cupo completo. Puedes retirar una inscripción para liberar un lugar.'}</p>}
        <h3 className="font-semibold">Asistentes registrados</h3>
        {!cerrado && <p className="text-xs text-surface-500">Puedes marcar asistió / no asistió desde el inicio de la actividad. Finalizarla conserva la lista y cierra los cambios.</p>}
        <ul className="divide-y divide-surface-200">{evento.asistentes.map(asistente=><li key={asistente.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
          <div className="min-w-0"><p className="break-words font-semibold">{asistente.nombre}{asistente.empresa?` · ${asistente.empresa}`:''}</p>
            <p className="break-words text-surface-600">{[asistente.correo,asistente.telefono].filter(Boolean).join(' · ')}</p>
            {asistente.observaciones && <p className="whitespace-pre-line break-words text-surface-600">{asistente.observaciones}</p>}</div>
          <label className="text-xs text-surface-600">Asistencia de {asistente.nombre}<select value={asistente.estado} disabled={saving||cerrado} onChange={event=>guardar(()=>actualizarAsistenciaEvento(id,asistente.id,event.target.value),'Asistencia actualizada')}
            className="mt-1 block rounded-lg border border-surface-200 p-2 text-sm">
            {Object.entries(ESTADOS_ASISTENTE).map(([value,label])=><option key={value} value={value}
              disabled={(['ASISTIO','NO_ASISTIO'].includes(value)&&Date.parse(evento.fecha_inicio)>now) || (value==='INSCRITO'&&Date.parse(evento.fecha_fin)<=now&&asistente.estado!==value)}>{label}</option>)}
          </select></label>
        </li>)}</ul>
        {!evento.asistentes.length && <p className="text-sm text-surface-500">Todavía no has registrado asistentes.</p>}
        {!cerrado && <div className="border-t border-surface-200 pt-4">
          {cierre ? <div className="space-y-3 rounded-lg bg-surface-50 p-3"><p className="text-sm">{cierre==='CANCELADO'?'¿Cancelar esta actividad?':'¿Finalizar esta actividad?'} Se conservarán los registros y se cerrarán las modificaciones.</p>
            <div className="flex flex-wrap gap-2"><Button size="sm" disabled={saving} onClick={()=>guardar(()=>cerrarEvento(id,cierre),cierre==='CANCELADO'?'Actividad cancelada':'Actividad finalizada')}>Confirmar</Button><Button size="sm" variant="outline" disabled={saving} onClick={()=>setCierre(null)}>Volver</Button></div>
          </div> : <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={saving||Date.parse(evento.fecha_fin)>now} onClick={()=>setCierre('FINALIZADO')}>Finalizar actividad</Button><Button size="sm" variant="outline" disabled={saving} onClick={()=>setCierre('CANCELADO')}>Cancelar actividad</Button></div>}
        </div>}
      </>}
    </div>
  </ModalBase>;
}
