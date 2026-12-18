import {expandirMuestrasCatacion} from '../muestras/reuniones.js';
import { mapCatador, mapMuestraYAnalisisFisico, mapSesionYAnalisisSensorial } from '../mappers.js';
import { vincularFichaMuestra } from '../muestras/detalle.js';

export function selectLaboratorioData({ rawCatadores, rawLaboratorios, rawCaficultores, rawFincas, rawLotes, rawVariedades, rawPreofertas, rawEvaluacionesFisicas, rawSesionesCatacion, rawInspeccionesMuestras = [],rawTrillasLab=[] }) {
  const reunionesCatacion=rawSesionesCatacion;
  rawSesionesCatacion=expandirMuestrasCatacion(rawSesionesCatacion);
  const mappedCatadores = rawCatadores.map((c) =>
    mapCatador(c, { laboratorios: rawLaboratorios })
  );

  const mappedFisicos = rawEvaluacionesFisicas.map((ev) => {
    const pre = rawPreofertas.find((p) => p.id === ev.preoferta_id);
    return { ...mapMuestraYAnalisisFisico(ev, {
      preofertas: rawPreofertas,
      caficultores: rawCaficultores,
      fincas: rawFincas,
      lotes: rawLotes,
      variedades: rawVariedades,
      laboratorios: rawLaboratorios,
      sesiones: rawSesionesCatacion,
    }), catador_ids: pre?.evaluacion_fisica_id === ev.id ? (pre.catador_ids || []) : [],
    puedeAsignarCatadores: ['EN_INSPECCION_CAMPO', 'PENDIENTE_EVALUACION_LAB'].includes(pre?.estado)
      && pre.laboratorio_asignado_id === ev.laboratorio_id
      && pre.evaluacion_fisica_id === ev.id && !pre.muestra_catacion_id };
  });

  const mappedSensoriales = rawSesionesCatacion.map((ses) =>
    mapSesionYAnalisisSensorial(ses, {
      preofertas: rawPreofertas,
      caficultores: rawCaficultores,
      fincas: rawFincas,
      lotes: rawLotes,
      variedades: rawVariedades,
      catadores: rawCatadores,
      evaluacionesFisicas: rawEvaluacionesFisicas,
    })
  );

  const mappedMuestras = mappedFisicos.map((muestra, indice) => {
    const registro = rawEvaluacionesFisicas[indice];
    const estado = muestra.estadoMuestraLab;
    const fichaDetalle = vincularFichaMuestra({ ...registro, estado }, {
      preofertas: rawPreofertas, fincas: rawFincas, caficultores: rawCaficultores,
      variedades: rawVariedades, laboratorios: rawLaboratorios, inspecciones: rawInspeccionesMuestras,
    });
    return { ...muestra, estado, fichaDetalle };
  });

  const mappedResultados = mappedFisicos.map((m) => ({
    ...m,
    estado: m.estadoResultado || 'Aprobada',
  }));

  return {
    reunionesCatacion,
    trillasPendientes:rawTrillasLab.filter(t=>t.trilla_id&&!t.informe_id&&t.estado==='en_evaluacion'),
    laboratorios: rawLaboratorios,
    preofertas: rawPreofertas,
    preofertasAsignadas: rawPreofertas.filter((pre) => pre.laboratorio_asignado_id
      && pre.estado === 'PENDIENTE_EVALUACION_LAB'
      && !rawEvaluacionesFisicas.some((ev) => ev.preoferta_id === pre.id
        && ev.laboratorio_id === pre.laboratorio_asignado_id && ev.etapa === 'FASE_1_FINCA_MUESTRA')),
    caficultores: rawCaficultores,
    fincas: rawFincas,
    lotes: rawLotes,
    variedades: rawVariedades,
    catadores: mappedCatadores,
    analisisFisicos: mappedFisicos,
    analisisSensoriales: mappedSensoriales,
    hojasCatacion: mappedSensoriales,
    muestras: mappedMuestras,
    resultados: mappedResultados,
  };
}

export const laboratorioData = {
  createInitialState: () => ({
    reunionesCatacion: [],
    catadores: [],
    analisisFisicos: [],
    analisisSensoriales: [],
    hojasCatacion: [],
    muestras: [],
    resultados: [],
    laboratorios: [],
    preofertas: [],
    preofertasAsignadas: [],
    trillasPendientes:[],
    caficultores: [],
    fincas: [],
    lotes: [],
    variedades: [],
  }),
  endpoints: {
    rawTrillasLab:{url:'/trillas',strictResponse:true},
    rawCatadores: { url: '/catadores', allPages: true, strictResponse: true },
    rawLaboratorios: '/laboratorios',
    rawCaficultores: '/caficultores',
    rawFincas: '/fincas',
    rawLotes: '/lotes-cultivo',
    rawVariedades: '/variedades-cafe',
    rawPreofertas: { url: '/preofertas', allPages: true, strictResponse: true },
    rawEvaluacionesFisicas: { url: '/evaluaciones-fisicas', allPages: true, strictResponse: true },
    rawSesionesCatacion: '/sesiones-catacion',
    rawInspeccionesMuestras: { url: '/inspecciones-finca', allPages: true },
  },
  routes: {
    '/laboratorio/catadores': ['rawCatadores', 'rawLaboratorios'],
    '/laboratorio/dashboard': ['rawTrillasLab', 'rawCaficultores', 'rawEvaluacionesFisicas', 'rawFincas', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
    '/laboratorio/analisis-fisico': ['rawTrillasLab','rawCaficultores', 'rawCatadores', 'rawEvaluacionesFisicas', 'rawFincas', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
    '/laboratorio/muestras': ['rawCaficultores', 'rawEvaluacionesFisicas', 'rawFincas', 'rawInspeccionesMuestras', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
    '/laboratorio/resultados': ['rawCaficultores', 'rawEvaluacionesFisicas', 'rawFincas', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
    '/laboratorio/analisis-sensorial': ['rawCaficultores', 'rawCatadores', 'rawEvaluacionesFisicas', 'rawFincas', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
    '/laboratorio/hojas-catacion': ['rawCaficultores', 'rawCatadores', 'rawEvaluacionesFisicas', 'rawFincas', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
  },
  allSources: ['rawCatadores', 'rawLaboratorios', 'rawCaficultores', 'rawFincas', 'rawLotes', 'rawVariedades', 'rawPreofertas', 'rawEvaluacionesFisicas', 'rawSesionesCatacion'],
  select: selectLaboratorioData,
};
