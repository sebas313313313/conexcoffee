import { useRef,useState } from 'react';
import toast from 'react-hot-toast';
import { ModalBase } from '@/components/modals';
import { useEmpresa } from '@/hooks/useEmpresa';
import { getErrorMessage } from '@/lib/httpErrors.js';

export default function DespacharMuestraBrokerModal({precinto,onClose,onSaved}) {
  const {brokers,despacharMuestraBroker}=useEmpresa();
  const [form,setForm]=useState(()=>({broker_id:'',empresa_courier:'',numero_guia_rastreo:'',
    fecha_despacho:new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,19)}));
  const [busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
  const control='mt-1 block w-full rounded-xl border border-surface-200 px-3 py-2 text-sm';
  const submit=async event=>{
    event.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');
    try {
      await despacharMuestraBroker(precinto.id,{...form,fecha_despacho:new Date(form.fecha_despacho).toISOString()});
      toast.success('Despacho registrado. El broker podrá recibir esta bolsa leyendo su QR.');onClose();
      try {await onSaved();}catch {toast.error('El despacho quedó registrado. Actualiza el inventario para verlo.');}
    } catch(failure){setError(getErrorMessage(failure));}
    finally{lock.current=false;setBusy(false);}
  };
  return <ModalBase isOpen onClose={()=>{if(!busy)onClose();}} title="Despachar muestra comercial al broker" size="lg">
    <form onSubmit={submit} className="space-y-4"><p className="text-sm text-surface-600">{precinto.codigo_suncho_precinto} · {precinto.codigo_oferta}. El café y el peso se tomarán de la inspección registrada.</p>
      <fieldset disabled={busy} className="space-y-4">
        <label className="block text-sm font-semibold">Broker destinatario *<select required value={form.broker_id} onChange={event=>setForm({...form,broker_id:event.target.value})} className={control}><option value="">Selecciona el broker</option>{brokers.filter(broker=>broker.activo!==false).map(broker=><option key={broker.id} value={broker.id}>{broker.nombre_empresa}</option>)}</select></label>
        {[['empresa_courier','Transportadora'],['numero_guia_rastreo','Número de guía']].map(([key,label])=><label key={key} className="block text-sm font-semibold">{label} *<input required maxLength={100} value={form[key]} onChange={event=>setForm({...form,[key]:event.target.value})} className={control} /></label>)}
        <label className="block text-sm font-semibold">Fecha y hora del despacho *<input required type="datetime-local" step="1" value={form.fecha_despacho} onChange={event=>setForm({...form,fecha_despacho:event.target.value})} className={control} /></label>
      </fieldset>{error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={onClose} className="rounded-xl border border-surface-200 px-4 py-2 text-sm">Cancelar</button><button type="submit" disabled={busy} className="rounded-xl bg-brand-terracota px-4 py-2 text-sm font-semibold text-white">{busy?'Guardando…':'Registrar despacho'}</button></div>
    </form>
  </ModalBase>;
}
