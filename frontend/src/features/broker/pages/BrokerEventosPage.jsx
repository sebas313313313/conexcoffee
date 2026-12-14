import { useState } from 'react';
import { Calendar, MapPin, Users } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { useBroker } from '@/hooks/useBroker';
import BrokerEventoForm from '../components/BrokerEventoForm';
import BrokerEventoDetalle from '../components/BrokerEventoDetalle';
import { TIPOS_EVENTO, fechaEvento, estadoEvento } from '../lib/eventos';
import { useEventClock } from '../hooks/useEventClock';

export default function BrokerEventosPage() {
  const {eventos,loading,error,refetch}=useBroker();
  const now=useEventClock();
  const [crear,setCrear]=useState(false),[seleccionado,setSeleccionado]=useState(null),[busqueda,setBusqueda]=useState(''),[tipo,setTipo]=useState('');
  const term=busqueda.trim().toLocaleLowerCase();
  const visibles=eventos.filter(evento=>(!tipo||evento.tipo===tipo) && [evento.titulo,evento.lugar,evento.ciudad,evento.pais].some(value=>value.toLocaleLowerCase().includes(term)));
  return <section className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-extrabold text-surface-900">Eventos y mesas de catación</h1>
      <p className="mt-1 text-sm text-surface-600">Organiza tus actividades, registra contactos y controla su asistencia.</p></div>
      <div className="flex gap-2"><Button variant="outline" disabled={loading} onClick={refetch}>Actualizar</Button><Button onClick={()=>setCrear(true)}>Crear actividad</Button></div>
    </header>
    <div className="flex flex-wrap gap-3"><label className="text-sm font-semibold">Buscar<input type="search" value={busqueda} onChange={event=>setBusqueda(event.target.value)} placeholder="Nombre, lugar o ciudad" className="mt-1 block rounded-lg border border-surface-200 px-3 py-2 font-normal" /></label>
      <label className="text-sm font-semibold">Tipo<select value={tipo} onChange={event=>setTipo(event.target.value)} className="mt-1 block rounded-lg border border-surface-200 px-3 py-2 font-normal"><option value="">Todos</option>{Object.entries(TIPOS_EVENTO).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div>
    <p className="text-xs text-surface-500">Fechas y horas en horario de Colombia (America/Bogota).</p>
    {loading?<p role="status">Cargando actividades…</p>:error?<p role="alert" className="rounded-lg bg-danger-50 p-4 text-sm text-danger-700">{error}</p>:<>
      {!visibles.length && <Card><p className="text-sm text-surface-600">{eventos.length?'No hay actividades que coincidan con la búsqueda.':'Todavía no has creado actividades. Crea tu primer evento o mesa de catación.'}</p></Card>}
      <div className="grid gap-4 lg:grid-cols-2">{visibles.map(evento=><Card key={evento.id} className="space-y-3">
        <div className="flex flex-wrap justify-between gap-2"><p className="text-xs font-semibold text-brand-terracota">{TIPOS_EVENTO[evento.tipo]}</p><span className="rounded-full bg-surface-100 px-2 py-1 text-xs font-semibold">{estadoEvento(evento,now)}</span></div>
        <h2 className="break-words text-lg font-bold">{evento.titulo}</h2>
        <p className="flex items-start gap-2 text-sm"><Calendar className="mt-0.5 h-4 w-4 shrink-0" /><span>{fechaEvento(evento.fecha_inicio)} — {fechaEvento(evento.fecha_fin)}</span></p>
        <p className="flex items-start gap-2 text-sm"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /><span>{evento.lugar} · {evento.ciudad}, {evento.pais}</span></p>
        <p className="flex items-center gap-2 text-sm text-surface-600"><Users className="h-4 w-4 shrink-0" />{evento.participantes} participantes{evento.cupo==null?'':` / ${evento.cupo} cupos`} · {evento.asistentes_presentes} asistieron</p>
        <Button variant="outline" size="sm" onClick={()=>setSeleccionado(evento.id)}>Ver actividad y asistentes</Button>
      </Card>)}</div>
    </>}
    {crear && <BrokerEventoForm onClose={()=>setCrear(false)} />}
    {seleccionado && <BrokerEventoDetalle key={seleccionado} id={seleccionado} onClose={()=>setSeleccionado(null)} />}
  </section>;
}
