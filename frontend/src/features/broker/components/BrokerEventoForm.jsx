import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui';
import { ModalBase } from '@/components/modals';
import { getErrorMessage } from '@/lib/httpErrors.js';
import { useBroker } from '@/hooks/useBroker';
import { eventoPayload, TIPOS_EVENTO } from '../lib/eventos';

export default function BrokerEventoForm({onClose}) {
  const {crearEvento}=useBroker();
  const [values,setValues]=useState({tipo:'EVENTO',titulo:'',descripcion:'',lugar:'',direccion:'',ciudad:'',pais:'',fecha_inicio:'',fecha_fin:'',cupo:''});
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const change=event=>setValues(current=>({...current,[event.target.name]:event.target.value}));
  const input=(name,label,max,type='text')=><label key={name} className="block text-sm font-semibold">{label}
    <input name={name} value={values[name]} onChange={change} type={type} required maxLength={max}
      className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" />
  </label>;
  const submit=async event=>{
    event.preventDefault();if(saving)return;setError('');setSaving(true);
    try {await crearEvento(eventoPayload(values));toast.success('Actividad creada');onClose();}
    catch(err){setError(getErrorMessage(err));}finally{setSaving(false);}
  };
  return <ModalBase isOpen onClose={()=>{if(!saving)onClose();}} title="Crear evento o mesa de catación" size="2xl">
    <form onSubmit={submit} className="space-y-4"><fieldset disabled={saving} className="space-y-4">
      <label className="block text-sm font-semibold">Tipo de actividad<select name="tipo" value={values.tipo} onChange={change} className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal">
        {Object.entries(TIPOS_EVENTO).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      {input('titulo','Nombre de la actividad',150)}
      <label className="block text-sm font-semibold">Descripción (opcional)<textarea name="descripcion" maxLength={3000} value={values.descripcion} onChange={change} className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" /></label>
      {input('lugar','Lugar / establecimiento',150)}{input('direccion','Dirección',400)}
      <div className="grid gap-4 sm:grid-cols-2">{input('ciudad','Ciudad',100)}{input('pais','País',80)}</div>
      <p className="text-sm text-surface-600">Ingresa el horario de Colombia (America/Bogota, UTC−5). La agenda se muestra en ese mismo horario.</p>
      <div className="grid gap-4 sm:grid-cols-2">{input('fecha_inicio','Inicio',undefined,'datetime-local')}{input('fecha_fin','Fin',undefined,'datetime-local')}</div>
      <label className="block text-sm font-semibold">Cupo (opcional)<input type="number" min="1" max="10000" step="1" name="cupo" value={values.cupo} onChange={change} className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" /><span className="text-xs font-normal text-surface-500">Vacío: sin límite de participantes.</span></label>
    </fieldset>
      {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={saving} loading={saving}>Crear actividad</Button></div>
    </form>
  </ModalBase>;
}
