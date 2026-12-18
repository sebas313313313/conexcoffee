import {useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {Button,Card} from '@/components/ui';
import {useLaboratorio} from '@/hooks/useLaboratorio';
import CrearReunionCatacionModal from '../components/CrearReunionCatacionModal';
const date=value=>new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'}).format(new Date(value));
export default function LaboratorioAnalisisSensorialPage(){
 const {reunionesCatacion=[],loading,error,refetch}=useLaboratorio();
 const [params,setParams]=useSearchParams();
 const [crear,setCrear]=useState(()=>Boolean(params.get('muestra')));
 const [buscar,setBuscar]=useState('');
 const visibles=reunionesCatacion.filter(r=>[r.titulo,r.codigo_sesion,...r.muestras.map(m=>m.codigo_preoferta)].some(value=>value.toLocaleLowerCase().includes(buscar.trim().toLocaleLowerCase())));
 return <section className="space-y-5">
  <header className="flex flex-wrap justify-between gap-3"><div><h1 className="text-2xl font-bold">Reuniones de catación</h1><p className="mt-1 text-sm text-surface-600">Varias muestras de distintas preofertas, cinco tazas por muestra y un panel común de catadores.</p></div>
   <div className="flex gap-2"><Button variant="outline" disabled={loading} onClick={refetch}>Actualizar</Button><Button onClick={()=>setCrear(true)}>Crear reunión</Button></div></header>
  <label className="block max-w-md text-sm font-semibold">Buscar reunión o preoferta<input value={buscar} onChange={e=>setBuscar(e.target.value)} className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" /></label>
  {loading?<p role="status">Cargando reuniones…</p>:error?<p role="alert" className="text-danger-700">{error}</p>:<>
   {!visibles.length&&<Card>No hay reuniones de catación para mostrar.</Card>}
   {visibles.map(reunion=><Card key={reunion.id} className="space-y-4">
    <div className="flex flex-wrap justify-between gap-3"><div><p className="font-mono text-xs text-surface-500">{reunion.codigo_sesion}</p><h2 className="text-xl font-bold">{reunion.titulo}</h2><p className="mt-1 text-sm text-surface-600">{date(reunion.fecha_sesion)} · Horario de Colombia</p></div><span className="text-sm font-semibold">{reunion.muestras_completadas}/{reunion.muestras.length} muestras completas</span></div>
    <p className="text-sm">Panel: {reunion.catadores.map(c=>c.nombre).join(', ')}</p>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-surface-200"><th className="p-2">Muestra</th><th className="p-2">Preoferta</th><th className="p-2">Café</th><th className="p-2">Evaluaciones</th><th className="p-2">SCA final</th></tr></thead>
     <tbody>{reunion.muestras.map(m=><tr key={m.id} className="border-b border-surface-100"><td className="p-2">{m.numero_muestra} · 5 tazas</td><td className="p-2 font-semibold">{m.codigo_preoferta}</td><td className="p-2">{m.variedad||'Sin registrar'}</td><td className="p-2">{m.catadores_completados}/{m.catadores_total}</td><td className="p-2">{m.puntuacion_sca_global==null?'Pendiente':Number(m.puntuacion_sca_global).toFixed(2)}</td></tr>)}</tbody>
    </table></div>
   </Card>)}
  </>}
  {crear&&<CrearReunionCatacionModal muestraInicial={params.get('muestra')} onClose={()=>{setCrear(false);setParams({});}}/>}
 </section>;
}
