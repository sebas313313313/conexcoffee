import { useEffect, useState } from 'react';
import { ModalBase } from '@/components/modals';
import { useEmpresa } from '@/hooks/useEmpresa';
import { getErrorMessage } from '@/lib/httpErrors.js';
import SensorialCafeResumen from './SensorialCafeResumen';
import InspeccionCampoResumen from './InspeccionCampoResumen';

const show = value => value == null || value === '' ? 'Sin registrar' : Array.isArray(value) ? value.join(', ') || 'Ninguno' : String(value);
const date = value => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString('es-CO', { timeZone: 'America/Bogota' }) : 'Sin registrar';
const fields = [
  ['codigo_analisis', 'Código del informe'], ['analista_nombre', 'Analista'],
  ['peso_muestra_analizada_gramos', 'Peso analizado (g)'], ['humedad_porcentaje', 'Humedad (%)'],
  ['densidad_g_l', 'Densidad (g/L)'], ['actividad_agua_aw', 'Actividad de agua (aW)'],
  ['factor_rendimiento', 'Factor de rendimiento'], ['defectos_primer_grupo', 'Defectos del primer grupo'],
  ['defectos_segundo_grupo', 'Defectos del segundo grupo'],
  ...[18, 17, 16, 15, 14].map(n => [`malla_${n}_porcentaje`, `Malla ${n} (%)`]),
  ['menor_malla_14_porcentaje', 'Menor a malla 14 (%)'],
];
const detailLabels = { peso_total: 'Peso total', almendra: 'Almendra', almendra_sana: 'Almendra sana',
  negro: 'Negro', cardenillo: 'Cardenillo', vinagre: 'Vinagre', reposado: 'Reposado', ambar: 'Ámbar', segundo_grupo_g: 'Defectos del segundo grupo' };

function Values({ entries }) {
  return <dl className="grid gap-3 sm:grid-cols-2">{entries.map(([label, value]) => <div key={label}>
    <dt className="text-xs text-surface-500">{label}</dt><dd className="text-sm font-medium text-surface-900 whitespace-pre-line">{show(value)}</dd>
  </div>)}</dl>;
}

export function InformeLaboratorioPanel({ preofertaId, onLoaded }) {
  const { consultarResultadosLaboratorio } = useEmpresa();
  const [response, setResponse] = useState(null);
  const [retry, setRetry] = useState(0);
  const scope = `${preofertaId}:${retry}`;
  const result = response?.scope === scope ? response.data : null;
  const error = response?.scope === scope ? response.error : null;
  useEffect(() => {
    let active = true;
    consultarResultadosLaboratorio(preofertaId).then(data => {
      if (active) { setResponse({ scope, data }); onLoaded?.(data); }
    }).catch(err => { if (active) { setResponse({ scope, error: getErrorMessage(err) }); onLoaded?.(null); } });
    return () => { active = false; };
  }, [preofertaId, consultarResultadosLaboratorio, onLoaded, scope]);

  if (error) return <div role="alert" className="space-y-2 text-sm text-danger-700">
    <p>{error}</p><button type="button" onClick={() => { onLoaded?.(null); setRetry(value => value + 1); }} className="underline">Reintentar informe</button>
  </div>;
  if (!result) return <p role="status" className="text-sm text-surface-500">Cargando resultados de laboratorio…</p>;
  return <InformeLaboratorioContenido result={result} />;
}

export function InformeLaboratorioContenido({ result }) {
  const physical = result.analisis_fisico;
  return <div className="space-y-5">
    <InspeccionCampoResumen inspeccion={result.inspeccion} />
    {result.precio_kg_usd != null && <section className="space-y-3 rounded-xl border border-surface-200 p-4">
      <h3 className="font-semibold text-surface-900">Condiciones comerciales publicadas</h3>
      <Values entries={[
        ['Precio por kilo (COP)',result.precio_kg_cop],['Precio por kilo (USD)',result.precio_kg_usd],
        ['TRM aplicada (COP/USD)',result.trm_cop],['Fecha TRM',result.fecha_trm],
        ['Empaque (kg por saco)',result.empaque_publicado_kg],['Instrucciones de empaque',result.instrucciones_empaque],
      ]} />
    </section>}
    <section className="space-y-3 rounded-xl border border-surface-200 p-4">
      <h3 className="font-semibold text-surface-900">Análisis físico · {result.laboratorio_asignado || 'Laboratorio sin registrar'}</h3>
      {physical ? <>
        <p className="text-sm">Dictamen: <strong>{physical.es_conforme === true ? 'Conforme' : physical.es_conforme === false ? 'No conforme' : 'Sin registrar'}</strong> · {date(physical.fecha_analisis)}</p>
        <Values entries={fields.map(([key, label]) => [label, physical[key]])} />
        {Object.keys(physical.detalle_analisis_fisico || {}).length > 0 && <details>
          <summary className="cursor-pointer text-sm font-semibold text-brand-terracota">Pesos y defectos registrados (g)</summary>
          <div className="mt-3"><Values entries={Object.entries(physical.detalle_analisis_fisico).filter(([key])=>key!=='base_granulometria').map(([key, value]) => [detailLabels[key] || key.replace(/^malla_(\d+)_g$/, 'Malla $1').replace(/_/g, ' '), value])} /></div>
        </details>}
      </> : <p className="text-sm text-surface-500">No hay análisis físico registrado.</p>}
    </section>
    <section className="space-y-3">
      <h3 className="font-semibold text-surface-900">Catación · {result.catadores_completados}/{result.catadores_total} resultados</h3>
      {!result.catadores.length && <p className="text-sm text-surface-500">No hay catadores asignados.</p>}
      {result.catadores.length>0 && <SensorialCafeResumen catadores={result.catadores} promedio={result.resultado_catacion} completados={result.catadores_completados} total={result.catadores_total} />}
      {result.catadores.length>0 && <details className="rounded-xl border border-surface-200 p-4">
        <summary className="cursor-pointer text-sm font-semibold text-brand-terracota">Ver hojas originales y observaciones de los catadores</summary>
        <div className="mt-4 space-y-3">
      {result.catadores.map(catador => <article key={catador.catador_id} className="space-y-3 rounded-xl border border-surface-200 p-4">
        <h4 className="font-semibold text-surface-900">{catador.nombre || 'Catador sin nombre'}</h4>
        {catador.puntaje_sca == null ? <p className="text-sm text-surface-500">Resultado pendiente.</p> : <>
          <p className="text-sm">SCA: <strong>{Number(catador.puntaje_sca).toFixed(2)}</strong> · Enviado: {date(catador.fecha_catacion)}</p>
          <p className="text-sm whitespace-pre-line">{catador.conclusion_catador || 'Sin conclusión registrada'}</p>
          {catador.detalle_evaluacion?.grupos?.map(group => <details key={group.numero}>
            <summary className="cursor-pointer text-sm font-semibold text-brand-terracota">Grupo {group.numero} · {group.cantidad_tazas} tazas · {show(group.puntuacion)} puntos</summary>
            <div className="mt-3"><Values entries={Object.entries({ ...group.respuestas, ...group.uniformidad }).map(([key, value]) => [key.replace(/([A-Z])/g, ' $1'), value])} /></div>
          </details>)}
          {catador.detalle_evaluacion?.notaFinal && <p className="text-sm whitespace-pre-line">Nota final: {catador.detalle_evaluacion.notaFinal}</p>}
          {!catador.detalle_evaluacion?.grupos?.length && <p className="text-xs text-surface-500">Esta hoja no tiene detalle por grupos guardado.</p>}
        </>}
      </article>)}
        </div>
      </details>}
    </section>
  </div>;
}

export default function InformeLaboratorioPreoferta({ preoferta, onClose }) {
  return <ModalBase isOpen onClose={onClose} title={`Resultados de laboratorio · ${preoferta.codigo}`} size="full">
    <div className="max-h-[75vh] overflow-y-auto p-1"><InformeLaboratorioPanel preofertaId={preoferta.id} /></div>
  </ModalBase>;
}
