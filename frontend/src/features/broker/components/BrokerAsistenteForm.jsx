import { useState } from 'react';
import { Button } from '@/components/ui';
import { asistentePayload } from '../lib/eventos';
const initial={nombre:'',empresa:'',correo:'',telefono:'',observaciones:''};

export default function BrokerAsistenteForm({onSave,saving}) {
  const [values,setValues]=useState(initial);
  const change=event=>setValues(current=>({...current,[event.target.name]:event.target.value}));
  const submit=async event=>{
    event.preventDefault();
    if(await onSave(asistentePayload(values)))setValues(initial);
  };
  return <form onSubmit={submit} className="space-y-3 rounded-xl border border-surface-200 p-4">
    <h3 className="font-semibold">Registrar asistente</h3>
    <p className="text-sm text-surface-600">Puede ser un contacto sin cuenta en la plataforma. Registra al menos correo o teléfono.</p>
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
      {[['nombre','Nombre completo',150,'text',true],['empresa','Empresa (opcional)',150,'text',false],
        ['correo','Correo electrónico',150,'email',!values.telefono.trim()],['telefono','Teléfono',30,'tel',!values.correo.trim()]
      ].map(([name,label,max,type,required])=><label key={name} className="block text-sm font-semibold">{label}
        <input name={name} type={type} maxLength={max} required={required} value={values[name]} onChange={change} className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" />
      </label>)}
      <label className="block text-sm font-semibold sm:col-span-2">Observaciones (opcional)<textarea name="observaciones" maxLength={2000} value={values.observaciones} onChange={change} className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" /></label>
    </fieldset>
    <Button type="submit" size="sm" disabled={saving} loading={saving}>Registrar asistente</Button>
  </form>;
}
