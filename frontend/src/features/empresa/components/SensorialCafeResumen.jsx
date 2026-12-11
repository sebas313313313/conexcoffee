import { useId, useState } from 'react';
import RadarChart from '@/components/data-display/RadarChart';
import { summarizeSensory } from '@/context/empresa/sensorial';

const score = value => value == null ? '—' : Number(value).toFixed(2);

export default function SensorialCafeResumen({ catadores = [], promedio, completados, total }) {
  const [selected, setSelected] = useState('');
  const [mode, setMode] = useState('valoracion');
  const selectorId = useId();
  const chosen = selected ? catadores.filter(item=>String(item.catador_id)===selected) : catadores;
  const summary = summarizeSensory(chosen,mode);
  const partial = Number(completados)<Number(total);
  return <div className="space-y-4 rounded-xl border border-surface-200 bg-surface-50/60 p-4">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-surface-500">Promedio SCA {partial ? 'parcial' : 'final'} del panel</p>
        <p className="mt-1 text-3xl font-bold tabular-nums text-surface-900">{score(promedio)}<span className="ml-1 text-sm font-normal text-surface-500">/ 100</span></p>
        <p className="mt-1 text-xs text-surface-500">{completados}/{total} catadores con resultado</p>
      </div>
      <div className="w-full space-y-1 sm:w-auto sm:min-w-48">
        <label htmlFor={selectorId} className="text-xs font-semibold text-surface-600">Perfil y grupos de</label>
        <select id={selectorId} value={selected} onChange={event=>setSelected(event.target.value)} className="block w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm">
          <option value="">Todos los catadores</option>
          {catadores.map(item=><option key={item.catador_id} value={item.catador_id}>{item.nombre || 'Catador sin nombre'}{item.puntaje_sca==null?' · Pendiente':''}</option>)}
        </select>
      </div>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <figure className="min-w-0 rounded-xl border border-surface-200 bg-white p-3">
        <figcaption className="text-sm font-semibold text-surface-900">Perfil sensorial del café</figcaption>
        <div className="mt-2 inline-flex rounded-lg bg-surface-100 p-1" role="group" aria-label="Escala del perfil sensorial">
          {[['valoracion','Valoración · 1–9'],['intensidad','Intensidad · 1–15']].map(([key,label])=><button key={key} type="button" aria-pressed={mode===key} onClick={()=>setMode(key)} className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${mode===key?'bg-white text-brand-terracota shadow-sm':'text-surface-600 hover:text-surface-900'}`}>{label}</button>)}
        </div>
        {summary.canDraw ? <div className="flex justify-center"><RadarChart data={Object.fromEntries(summary.profile.map(axis=>[axis.label,axis.value]))} size={280} compact maxValue={summary.max} levels={mode==='valoracion'?3:5} color="var(--color-brand-terracota)" ariaLabel={`Perfil sensorial: ${mode}, promedio por catador, escala ${mode==='valoracion'?'1 a 9':'1 a 15'}`} /></div>
          : <p className="flex min-h-40 items-center justify-center p-4 text-center text-sm text-surface-500">No hay suficientes atributos guardados para dibujar este perfil. Puedes consultar las hojas originales debajo.</p>}
        <dl className="grid grid-cols-4 gap-2 border-t border-surface-100 pt-3 text-center">{summary.profile.map(axis=><div key={axis.label}><dt className="text-[10px] text-surface-500">{axis.label}</dt><dd className="text-xs font-semibold tabular-nums text-surface-800">{score(axis.value)}</dd></div>)}</dl>
        <p className="mt-2 text-[11px] text-surface-500">Promedio de los grupos registrados por catador. {summary.detailedCount} de {summary.completedCount} hojas con detalle. Esta escala es distinta del puntaje SCA.</p>
      </figure>
      <div className="space-y-4">
        <figure className="rounded-xl border border-surface-200 bg-white p-3">
          <figcaption className="text-sm font-semibold text-surface-900">Puntaje por grupo</figcaption>
          <p className="mt-1 text-xs text-surface-500">{selected ? 'Puntaje registrado' : 'Promedio de las hojas'} · Escala 0–100 · 5 tazas evaluadas en conjunto por grupo</p>
          {summary.hasGroups ? <div className="mt-4 grid grid-cols-5 gap-2" role="img" aria-label={`Puntajes por grupo: ${summary.groups.map(group=>`grupo ${group.number}, ${score(group.value)}${group.value===null?'':' puntos'}`).join('; ')}`}>
            {summary.groups.map(group=><div key={group.number} className="min-w-0 text-center">
              <p className="text-[11px] font-semibold tabular-nums text-surface-700">{score(group.value)}</p>
              <div className="relative mt-1 h-28 overflow-hidden rounded-md bg-surface-100"><div className="absolute inset-x-0 bottom-0 rounded-md bg-brand-terracota" style={{height:`${group.value ?? 0}%`}} /></div>
              <p className="mt-1 text-xs font-semibold text-surface-600">G{group.number}</p>
              <p className="text-[10px] text-surface-400">{group.count} {group.count===1?'hoja':'hojas'}</p>
            </div>)}
          </div> : <p className="py-8 text-center text-sm text-surface-500">Sin puntajes por grupo registrados.</p>}
        </figure>
        <figure className="rounded-xl border border-surface-200 bg-white p-3">
          <figcaption className="mb-3 text-sm font-semibold text-surface-900">Comparación entre catadores · SCA / 100</figcaption>
          <div className="space-y-3">{catadores.map(item=><div key={item.catador_id}>
            <div className="mb-1 flex items-start justify-between gap-2 text-xs"><span className="min-w-0 text-surface-600">{item.nombre || 'Catador sin nombre'}</span><span className="shrink-0 font-semibold tabular-nums text-surface-900">{item.puntaje_sca==null?'Pendiente':score(item.puntaje_sca)}</span></div>
            {item.puntaje_sca!=null && <div className="h-2 overflow-hidden rounded-full bg-surface-100" role="img" aria-label={`${item.nombre || 'Catador'}: ${score(item.puntaje_sca)} puntos sobre 100`}><div className="h-full rounded-full bg-brand-teal" style={{width:`${Math.max(0,Math.min(100,Number(item.puntaje_sca)||0))}%`}} /></div>}
          </div>)}</div>
        </figure>
      </div>
    </div>
    {summary.descriptors.length>0 && <div><p className="mb-2 text-xs font-semibold text-surface-600">Descriptores registrados</p><div className="flex flex-wrap gap-1.5">{summary.descriptors.map(descriptor=><span key={descriptor} className="rounded-full border border-brand-terracota/15 bg-brand-tint px-2.5 py-1 text-xs text-brand-terracota">{descriptor}</span>)}</div></div>}
  </div>;
}
