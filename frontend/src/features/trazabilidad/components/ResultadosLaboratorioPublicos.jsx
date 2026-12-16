import { useState } from 'react';
import { FlaskConical, Award } from 'lucide-react';
import RadarChart from '@/components/data-display/RadarChart';
import { perfilPublico } from '../lib/laboratorio';

const fields=[['humedad_porcentaje','Humedad','%'],['densidad_g_l','Densidad','g/L'],['actividad_agua_aw','Actividad de agua','aw'],
  ['factor_rendimiento','Factor de rendimiento',''],['defectos_primer_grupo','Defectos · primer grupo',''],['defectos_segundo_grupo','Defectos · segundo grupo','']];
const mallas=[['malla_18_porcentaje','Malla 18'],['malla_17_porcentaje','Malla 17'],['malla_16_porcentaje','Malla 16'],
  ['malla_15_porcentaje','Malla 15'],['malla_14_porcentaje','Malla 14'],['menor_malla_14_porcentaje','Menor a malla 14']];
const number=value=>new Intl.NumberFormat('es-CO',{maximumFractionDigits:3}).format(Number(value));
const date=value=>value?new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeZone:'America/Bogota'}).format(new Date(value)):null;

export default function ResultadosLaboratorioPublicos({laboratorio}) {
  const [mode,setMode]=useState('valoracion');
  const fisico=laboratorio?.analisis_fisico,catacion=laboratorio?.catacion;
  const complete=catacion?.estado==='COMPLETA' && catacion.puntaje_sca!=null;
  const profile=perfilPublico(catacion,mode);
  return <section className="space-y-5 rounded-2xl border border-surface-200 bg-white p-5 shadow-sm sm:p-6" aria-label="Resultados de laboratorio del café">
    <div className="flex flex-wrap items-start justify-between gap-3"><div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-surface-900"><FlaskConical className="h-5 w-5 text-brand-terracota" />Calidad y resultados de laboratorio</h2>
      <p className="mt-1 text-sm text-surface-600">Resultados registrados para el café de este saco o muestra.</p>
    </div><span className="rounded-full bg-surface-100 px-3 py-1 text-xs font-semibold text-surface-700">{complete?'Catación completa':fisico?'Catación pendiente':'En evaluación'}</span></div>
    {fisico ? <div className="space-y-4">
      <div><h3 className="font-semibold text-surface-900">Análisis físico de la muestra en finca</h3>
        <p className="mt-1 text-sm text-surface-600">{[fisico.laboratorio,fisico.codigo_analisis,date(fisico.fecha_analisis)].filter(Boolean).join(' · ')}</p>
        {typeof fisico.es_conforme==='boolean' && <p className="mt-1 text-sm font-semibold text-surface-800">Dictamen: {fisico.es_conforme?'Conforme':'No conforme'}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">{fields.filter(([key])=>fisico[key]!=null).map(([key,label,unit])=><div key={key} className="rounded-xl bg-surface-50 p-3">
        <dt className="text-xs text-surface-500">{label}</dt><dd className="mt-1 font-semibold text-surface-900">{number(fisico[key])}{unit?` ${unit}`:''}</dd>
      </div>)}</dl>
      {mallas.some(([key])=>fisico[key]!=null) && <details className="rounded-xl border border-surface-200 p-3"><summary className="cursor-pointer text-sm font-semibold text-brand-terracota">Distribución por mallas</summary>
        <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{mallas.filter(([key])=>fisico[key]!=null).map(([key,label])=><div key={key}><dt className="text-xs text-surface-500">{label}</dt><dd className="text-sm font-semibold">{number(fisico[key])} %</dd></div>)}</dl>
      </details>}
    </div> : <p className="rounded-xl bg-surface-50 p-4 text-sm text-surface-600">El laboratorio todavía no ha registrado el análisis físico. Los resultados se mostrarán aquí cuando estén disponibles.</p>}
    <div className="border-t border-surface-200 pt-5">
      <h3 className="flex items-center gap-2 font-semibold text-surface-900"><Award className="h-5 w-5 text-brand-terracota" />Catación y perfil sensorial</h3>
      {complete ? <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="space-y-4"><div className="rounded-2xl bg-brand-tint p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-terracota">Puntaje SCA final del panel</p>
          <p className="mt-2 text-5xl font-bold tabular-nums text-surface-900">{Number(catacion.puntaje_sca).toFixed(2)}<span className="ml-1 text-base font-normal text-surface-500">/ 100</span></p>
          <p className="mt-2 text-xs text-surface-600">Promedio de {catacion.catadores_completados} evaluaciones completadas.</p>
        </div>
          {catacion.perfil_sensorial?.descriptores?.length>0 && <div><h4 className="text-sm font-semibold">Notas sensoriales registradas</h4><div className="mt-2 flex flex-wrap gap-2">{catacion.perfil_sensorial.descriptores.map(label=><span key={label} className="rounded-full border border-surface-200 px-3 py-1 text-xs text-surface-700">{label}</span>)}</div></div>}
        </div>
        <figure className="min-w-0 rounded-2xl border border-surface-200 p-4"><figcaption className="font-semibold text-surface-900">Perfil sensorial promedio</figcaption>
          <div className="mt-3 inline-flex flex-wrap gap-1 rounded-lg bg-surface-100 p-1" role="group" aria-label="Escala sensorial">
            {[['valoracion','Valoración · 1–9'],['intensidad','Intensidad · 1–15']].map(([value,label])=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>setMode(value)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${mode===value?'bg-white text-brand-terracota shadow-sm':'text-surface-600'}`}>{label}</button>)}
          </div>
          {profile.disponible ? <><div className="flex justify-center"><RadarChart data={profile.datos} compact size={320} maxValue={profile.max} levels={mode==='valoracion'?3:5} animated={false} ariaLabel={`Perfil sensorial promedio del café, ${mode}, escala de 1 a ${profile.max}`} /></div>
            <dl className="grid grid-cols-4 gap-2 text-center">{Object.entries(profile.datos).map(([label,value])=><div key={label}><dt className="text-[10px] text-surface-500">{label}</dt><dd className="text-xs font-semibold">{Number(value).toFixed(2)}</dd></div>)}</dl></>
            : <p className="my-6 text-sm text-surface-500">El puntaje SCA está registrado, pero no hay suficientes atributos sensoriales guardados para dibujar esta gráfica.</p>}
          <p className="mt-3 text-xs text-surface-500">Promedio de los grupos por catador y luego del panel. La escala sensorial es distinta del puntaje SCA de 0 a 100.</p>
        </figure>
      </div> : <div className="mt-3 rounded-xl bg-surface-50 p-4 text-sm text-surface-600"><p>El puntaje SCA y la gráfica sensorial estarán disponibles cuando todos los catadores terminen sus evaluaciones.</p>
        {catacion?.catadores_total>0 && <p className="mt-2 font-semibold">{catacion.catadores_completados} de {catacion.catadores_total} evaluaciones completadas.</p>}
      </div>}
    </div>
  </section>;
}
