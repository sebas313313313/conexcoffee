const conditions=[['estibas_madera_presentes','Estibas presentes'],['lugar_limpio_ventilado','Lugar limpio, seco y ventilado'],['empaque_bolsa_hermetica','Bolsa hermética']];
const labels={CONFORME:'Conforme',SUBSANABLE:'Subsanable · Requiere correcciones',NO_CONFORME:'No conforme'};
export default function InspeccionCampoResumen({inspeccion}){
 if(!inspeccion)return <p className="text-sm text-surface-500">No hay inspección de campo registrada.</p>;
 const alert=conditions.some(([key])=>inspeccion[key]===false) || inspeccion.resultado_inspeccion!=='CONFORME';
 const photos=Array.isArray(inspeccion.fotos_evidencia)?inspeccion.fotos_evidencia:[];
 return <section className={`space-y-3 rounded-xl border p-4 ${alert?'border-brand-terracota/40 bg-brand-tint':'border-surface-200 bg-surface-50'}`}>
  <h3 className="font-semibold text-surface-900">Inspección de campo · {labels[inspeccion.resultado_inspeccion] || 'Dictamen sin registrar'}</h3>
  {alert && <p className="text-sm font-semibold text-danger-700">Hay hallazgos pendientes de revisión por la empresa. Este informe no acredita que todas las condiciones estén cumplidas.</p>}
  <p className="text-xs text-surface-500">AT: {inspeccion.tecnico_nombre || 'Sin registrar'} · {inspeccion.fecha_visita?new Date(inspeccion.fecha_visita).toLocaleString('es-CO',{timeZone:'America/Bogota'}):'Fecha sin registrar'}</p>
  <dl className="grid gap-3 sm:grid-cols-2">{conditions.map(([key,label])=><div key={key}><dt className="text-xs text-surface-500">{label}</dt><dd className={`text-sm font-semibold ${inspeccion[key]===false?'text-danger-700':'text-surface-900'}`}>{inspeccion[key]===true?'Cumple':inspeccion[key]===false?'No cumple':'Sin registrar'}</dd></div>)}
   <div><dt className="text-xs text-surface-500">Humedad registrada</dt><dd className="text-sm font-semibold text-surface-900">{inspeccion.humedad_pergamino_porcentaje == null?'Sin registrar':`${inspeccion.humedad_pergamino_porcentaje} %`}</dd></div>
  </dl>
  <dl className="grid gap-3 sm:grid-cols-2">{[['codigo_precinto_muestra_lab','Precinto · Laboratorio (1 kg)'],['codigo_precinto_muestra_comercial','Precinto · Comercial (5 kg)']].map(([key,label]) => <div key={key}><dt className="text-xs text-surface-500">{label}</dt><dd className="break-all font-mono text-xs text-surface-900">{inspeccion[key] || 'Sin registrar'}</dd></div>)}</dl>
  <div><p className="text-xs text-surface-500">Observaciones y acciones recomendadas</p><p className="whitespace-pre-line text-sm text-surface-900">{inspeccion.observaciones_tecnicas || 'Sin observaciones registradas'}</p></div>
  {photos.length>0 && <details><summary className="cursor-pointer text-sm font-semibold text-brand-terracota">Evidencias de la inspección ({photos.length})</summary><div className="mt-3 grid grid-cols-2 gap-3">{photos.map((photo,index)=><figure key={index}><img src={typeof photo==='string'?photo:photo.url} alt={`Evidencia ${index+1} de la inspección`} className="h-32 w-full rounded-lg object-cover" /><figcaption className="text-xs text-surface-500">{photo.tipo || `Evidencia ${index+1}`}</figcaption></figure>)}</div></details>}
 </section>;
}
