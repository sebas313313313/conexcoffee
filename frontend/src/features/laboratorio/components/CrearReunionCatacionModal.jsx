import {useEffect,useState} from 'react';
import {ModalBase} from '@/components/modals';
import {Button} from '@/components/ui';
import {useLaboratorio} from '@/hooks/useLaboratorio';
import { getErrorMessage } from '@/lib/httpErrors.js';
import toast from 'react-hot-toast';

export default function CrearReunionCatacionModal({onClose,muestraInicial}) {
 const {consultarMuestrasCatacion,crearReunionCatacion,catadores}=useLaboratorio();
 const [muestras,setMuestras]=useState(null),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 const [titulo,setTitulo]=useState(''),[objetivo,setObjetivo]=useState('Evaluación sensorial de muestras de café');
 const [fecha,setFecha]=useState(()=>new Date(Date.now()-5*3600000).toISOString().slice(0,16));
 const [seleccion,setSeleccion]=useState(muestraInicial?[muestraInicial]:[]),[panel,setPanel]=useState([]);
 useEffect(()=>{
  const controller=new AbortController();
  consultarMuestrasCatacion(controller.signal).then(data=>{if(!controller.signal.aborted){setMuestras(data);setSeleccion(current=>current.filter(id=>data.some(m=>m.evaluacion_fisica_id===id)));}})
   .catch(err=>{if(!controller.signal.aborted)setError(getErrorMessage(err));});
  return ()=>controller.abort();
 },[consultarMuestrasCatacion]);
 const toggle=(setter,value)=>setter(current=>current.includes(value)?current.filter(id=>id!==value):[...current,value]);
 const submit=async event=>{
  event.preventDefault();if(saving)return;setSaving(true);setError('');
  try {
   await crearReunionCatacion({titulo,objetivo,fecha_sesion:new Date(fecha+'-05:00').toISOString(),muestras:seleccion,catador_ids:panel});
   toast.success('Reunión creada. El panel ya tiene asignadas todas las muestras.');onClose();
  }catch(err){setError(getErrorMessage(err));}finally{setSaving(false);}
 };
 return <ModalBase isOpen onClose={()=>{if(!saving)onClose();}} title="Crear reunión de catación" size="full">
  <form onSubmit={submit} className="space-y-4"><fieldset disabled={saving} className="space-y-4">
   <p className="text-sm text-surface-600">Cada muestra pertenece a una preoferta y se evalúa como un grupo de cinco tazas. El mismo panel evaluará todas las muestras seleccionadas.</p>
   <label className="block text-sm font-semibold">Nombre de la reunión<input required minLength={3} maxLength={200} value={titulo} onChange={e=>setTitulo(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-200 p-2" /></label>
   <label className="block text-sm font-semibold">Objetivo<textarea maxLength={2000} value={objetivo} onChange={e=>setObjetivo(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-200 p-2" /></label>
   <label className="block text-sm font-semibold">Fecha y hora · Colombia<input required type="datetime-local" value={fecha} onChange={e=>setFecha(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-200 p-2" /></label>
   <section className="space-y-2"><h3 className="font-semibold">Muestras de tu laboratorio · {seleccion.length} seleccionadas</h3>
    {muestras===null?<p role="status" className="text-sm">Consultando análisis físicos disponibles…</p>:!muestras.length?<p className="text-sm text-surface-600">No hay muestras disponibles. Registra el análisis físico y verifica que la muestra no pertenezca a otra reunión.</p>:
     <div className="max-h-56 divide-y divide-surface-100 overflow-y-auto rounded-xl border border-surface-200">{muestras.map(muestra=><label key={muestra.evaluacion_fisica_id} className="flex items-center gap-3 p-3 text-sm">
      <input type="checkbox" checked={seleccion.includes(muestra.evaluacion_fisica_id)} onChange={()=>toggle(setSeleccion,muestra.evaluacion_fisica_id)} />
      <span><strong>{muestra.codigo_preoferta}</strong> · {muestra.variedad||'Variedad sin registrar'}<span className="block text-xs text-surface-500">{muestra.codigo_analisis} · {muestra.nombre_finca||'Finca sin registrar'} · 5 tazas</span></span>
     </label>)}</div>}
   </section>
   <section className="space-y-2"><h3 className="font-semibold">Panel de catadores · {panel.length} seleccionados</h3>
    <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">{catadores.filter(c=>c.activo!==false).map(catador=><label key={catador.id} className="flex items-center gap-2 rounded-lg border border-surface-200 p-3 text-sm">
     <input type="checkbox" checked={panel.includes(catador.id)} onChange={()=>toggle(setPanel,catador.id)} />
     {[catador.nombres,catador.apellidos].filter(Boolean).join(' ')||catador.nombre||'Catador sin nombre'}
    </label>)}</div>
   </section>
  </fieldset>{error&&<p role="alert" className="text-sm text-danger-700">{error}</p>}
   <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" loading={saving} disabled={saving||!muestras?.length||!seleccion.length||!panel.length}>Crear reunión y asignar panel</Button></div>
  </form>
 </ModalBase>;
}
