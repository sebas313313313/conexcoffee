

export function selectLaboratorioSummary(state) {
  const { analisisFisicos,preofertasAsignadas=[],trillasPendientes=[] } = state;
  // ── DASHBOARD COMPUTED DATA ────────────────────────────────────────────────
  const metric=(value)=>value==null||value===''||!Number.isFinite(Number(value))?null:Number(value);
  const readings=analisisFisicos.map(a=>metric(a.humedad_porcentaje)).filter(value=>value!==null);
  const avgHumedad=readings.length ? `${(readings.reduce((total,value)=>total+value,0)/readings.length).toFixed(1)}%` : 'Sin datos';

  const stats = [
    {
      label: 'Muestras pendientes',
      value: String(preofertasAsignadas.length+trillasPendientes.length),
      change: 'Asignadas sin análisis registrado',
      iconName: 'FlaskConical',
    },
    {
      label: 'Análisis registrados',
      value: String(analisisFisicos.length),
      change: 'Registros de tu laboratorio',
      iconName: 'ClipboardCheck',
    },
    {
      label: 'Humedad Promedio',
      value: avgHumedad,
      change: `${readings.length} mediciones registradas`,
      iconName: 'Droplets',
    },
    {
      label: 'Análisis no conformes',
      value: String(analisisFisicos.filter((a) => a.es_conforme === false).length),
      change: 'Según el dictamen registrado',
      iconName: 'AlertTriangle',
    },
  ];

  const muestrasResumen = [...analisisFisicos].sort((a,b)=>(Date.parse(b.fecha_analisis)||0)-(Date.parse(a.fecha_analisis)||0)).slice(0, 6).map((a) => ({
    id:a.id,
    codigo: a.codigo,
    lote_origen: a.codigoLote,
    finca:Object.hasOwn(a,'finca_origen')?a.finca_origen:a.finca,
    caficultor:Object.hasOwn(a,'caficultor_origen')?a.caficultor_origen:a.caficultor,
    variedad:Object.hasOwn(a,'variedad_origen')?a.variedad_origen:a.variedad,
    humedad:metric(a.humedad_porcentaje)===null?null:`${metric(a.humedad_porcentaje)}%`,
    factor_rendimiento: a.factor_rendimiento,
    merma: a.merma,
    puntaje_sca: a.puntaje_sca,
    estado: a.es_conforme===true?'Conforme':a.es_conforme===false?'No conforme':'Pendiente',
  }));
  return { stats, muestrasResumen };
}
