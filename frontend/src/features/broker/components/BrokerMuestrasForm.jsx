import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ModalBase } from '@/components/modals';
import { useBroker } from '@/hooks/useBroker';
import { getErrorMessage } from '@/lib/httpErrors.js';
import { number } from '../lib/format';
import { localDateTime,dispatchPayload,deliveryPayload } from '../lib/muestras';

const control='mt-1 block w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm font-normal';
const emptyDestination=()=>({comprador_id:'',nombre:'',empresa:'',correo:'',telefono:'',pais:'',ciudad:'',direccion:''});
const newItem=()=>({banco_id:'',cantidad_paquetes:'1',peso_paquete_gramos:'150'});
function Field({label,required=false,...props}) { return <label className="block text-sm font-semibold">{label}{required?' *':''}<input {...props} required={required} className={control} /></label>; }

export default function BrokerMuestrasForm({ kind, shipment, onClose }) {
  const { muestras,compradores,registrarEnvioMuestras,registrarEntregaMuestra }=useBroker();
  const [form,setForm]=useState(()=>kind==='enviar'?{destinatario:emptyDestination(),items:[newItem()],empresa_courier:'',numero_guia_rastreo:'',fecha_envio:localDateTime(),observaciones:''}
      :{fecha_entrega:localDateTime(),recibido_por:'',observaciones:''});
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  const update=(key,value)=>setForm(previous=>({...previous,[key]:value}));
  const field=(key,label,type='text',required=true,extra={})=><Field label={label} type={type} required={required} value={form[key]} onChange={event=>update(key,event.target.value)} {...extra} />;
  const updateItem=(index,key,value)=>setForm(previous=>({...previous,items:previous.items.map((item,i)=>i===index?{...item,[key]:value}:item)}));
  const chooseBuyer=id=>{
    const buyer=compradores.find(row=>row.id===id);
    update('destinatario',buyer?{comprador_id:buyer.id,nombre:buyer.nombre_empresa || '',empresa:buyer.nombre_empresa || '',correo:buyer.correo_electronico || '',
      telefono:buyer.telefono_contacto || '',pais:buyer.pais_destino || '',ciudad:buyer.ciudad || '',direccion:buyer.direccion_entrega || ''}:emptyDestination());
  };
  const available=muestras.filter(row=>Number(row.saldo_gramos)>=130);
  const save=async event=>{
    event.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');
    try {
      if(kind==='enviar')await registrarEnvioMuestras(dispatchPayload(form));
      else await registrarEntregaMuestra(shipment.id,deliveryPayload(form));
      toast.success(kind==='enviar'?'Envío registrado':'Entrega registrada');onClose();
    } catch(failure){setError(getErrorMessage(failure,'No se pudo guardar el movimiento.'));}
    finally {lock.current=false;setBusy(false);}
  };
  return <ModalBase isOpen onClose={()=>{if(!busy)onClose();}} title={kind==='enviar'?'Registrar envío de muestras':`Registrar entrega · ${shipment.codigo}`} size="2xl">
    <form onSubmit={save} className="space-y-5"><fieldset disabled={busy} className="space-y-4">
      {kind==='enviar' && <>
        <p className="text-sm text-surface-600">Prepara paquetes de 130–150 g. Un envío puede incluir varios cafés y descontará cada uno de su recepción de origen.</p>
        <label className="block text-sm font-semibold">Destinatario<select value={form.destinatario.comprador_id} onChange={event=>chooseBuyer(event.target.value)} className={control}><option value="">Interesado / contacto sin cuenta vinculada</option>{compradores.map(buyer=><option key={buyer.id} value={buyer.id}>{buyer.nombre_empresa}</option>)}</select></label>
        <div className="grid gap-4 sm:grid-cols-2">{[['nombre','Nombre del destinatario',true,150],['empresa','Empresa',false,150],['correo','Correo',false,150],['telefono','Teléfono',false,30],['pais','País',true,80],['ciudad','Ciudad',true,100],['direccion','Dirección de entrega',true,400]].map(([key,label,required,maxLength])=><Field key={key} label={label} required={required} maxLength={maxLength} type={key==='correo'?'email':'text'} value={form.destinatario[key]} onChange={event=>setForm(previous=>({...previous,destinatario:{...previous.destinatario,[key]:event.target.value}}))} />)}</div>
        <p className="text-xs text-surface-500">Registra al menos un correo o teléfono. Los datos de entrega se guardan con este envío.</p>
        <section className="space-y-3"><h3 className="font-semibold">Paquetes que se envían</h3>{form.items.map((item,index)=>{
          const bank=available.find(row=>row.id===item.banco_id);
          return <div key={index} className="space-y-3 rounded-xl border border-surface-200 p-3">
            <label className="block text-sm font-semibold">Recepción de origen *<select required value={item.banco_id} onChange={event=>updateItem(index,'banco_id',event.target.value)} className={control}><option value="">Selecciona café del banco</option>{available.map(row=><option key={row.id} value={row.id} disabled={form.items.some((other,i)=>i!==index && other.banco_id===row.id)}>{row.codigo_preoferta} · {row.codigo} · {number(row.saldo_gramos)} g disponibles</option>)}</select></label>
            <div className="grid gap-3 sm:grid-cols-2"><Field label="Cantidad de paquetes" type="number" required min="1" step="1" max={bank?Math.min(10000,Math.floor(bank.saldo_gramos/Number(item.peso_paquete_gramos || 150))):10000} value={item.cantidad_paquetes} onChange={event=>updateItem(index,'cantidad_paquetes',event.target.value)} /><Field label="Gramos por paquete" type="number" required min="130" max="150" step="1" value={item.peso_paquete_gramos} onChange={event=>updateItem(index,'peso_paquete_gramos',event.target.value)} /></div>
            <div className="flex justify-between gap-3 text-xs"><span>Se descontarán {number(Number(item.cantidad_paquetes)*Number(item.peso_paquete_gramos))} g.</span>{form.items.length>1 && <button type="button" onClick={()=>update('items',form.items.filter((_,i)=>i!==index))} className="font-semibold text-danger-700">Quitar café</button>}</div>
          </div>;
        })}<button type="button" disabled={form.items.length>=Math.min(20,available.length)} onClick={()=>update('items',[...form.items,newItem()])} className="text-sm font-semibold text-brand-terracota disabled:opacity-50">Agregar otro café</button></section>
        <div className="grid gap-4 sm:grid-cols-2">{field('empresa_courier','Mensajería local','text',true,{maxLength:100})}{field('numero_guia_rastreo','Número de guía','text',true,{maxLength:100})}</div>
        {field('fecha_envio','Fecha y hora del envío','datetime-local')}
      </>}
      {kind==='entregar' && <><p className="text-sm text-surface-600">Destinatario: {shipment.nombre_destinatario} · Guía: {shipment.numero_guia_rastreo}</p>{field('fecha_entrega','Fecha y hora de entrega','datetime-local',true,{min:localDateTime(shipment.fecha_envio)})}{field('recibido_por','Nombre de quien recibió','text',true,{maxLength:150})}</>}
      <label className="block text-sm font-semibold">Observaciones<textarea value={form.observaciones} maxLength={2000} onChange={event=>update('observaciones',event.target.value)} rows={3} className={control} /></label>
    </fieldset>{error && <p role="alert" className="rounded-xl bg-danger-50 p-3 text-sm text-danger-700">{error}</p>}
    <div className="flex justify-end gap-3 border-t border-surface-200 pt-4"><button type="button" disabled={busy} onClick={onClose} className="rounded-xl border border-surface-200 px-4 py-2 text-sm font-semibold">Cancelar</button><button type="submit" disabled={busy} className="rounded-xl bg-brand-terracota px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?'Guardando…':'Guardar registro'}</button></div>
    </form>
  </ModalBase>;
}
