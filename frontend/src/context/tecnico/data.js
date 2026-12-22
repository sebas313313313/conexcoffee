import { mapInspeccion } from '../mappers.js';

export function selectTecnicoData({ rawInspecciones, rawPreofertas, rawCaficultores, rawFincas, rawLotes, rawTecnicos }) {
  const mappedVisitas = rawInspecciones.map((ins) =>
    mapInspeccion(ins, {
      preofertas: rawPreofertas,
      caficultores: rawCaficultores,
      fincas: rawFincas,
      lotes: rawLotes,
    })
  );

  const pendientes = rawPreofertas
    .filter((pre) => pre.asistente_tecnico_id
      && ['EN_INSPECCION_CAMPO', 'PENDIENTE_EVALUACION_LAB'].includes(pre.estado)
      && !rawInspecciones.some((ins) => ins.preoferta_id === pre.id
        && ins.asistente_tecnico_id === pre.asistente_tecnico_id))
    .map((pre) => {
      const finca = pre.finca_asignada?.id === pre.finca_id
        ? pre.finca_asignada : rawFincas.find((f) => f.id === pre.finca_id);
      const caficultor = pre.productor_asignado?.id === pre.caficultor_id
        ? pre.productor_asignado : rawCaficultores.find((c) => c.id === pre.caficultor_id);
      return {
        id: `asignacion-${pre.id}`,
        codigo: pre.codigo_preoferta,
        preoferta_id: pre.id,
        asistente_tecnico_id: pre.asistente_tecnico_id,
        finca_id: finca?.id || pre.finca_id,
        finca_cargada: Boolean(finca),
        latitud: finca?.latitud ?? null,
        longitud: finca?.longitud ?? null,
        finca: finca?.nombre_finca || finca?.nombre || 'Finca pendiente de cargar',
        caficultor: [caficultor?.nombres, caficultor?.apellidos].filter(Boolean).join(' '),
        municipio: finca?.municipio || '',
        estado: 'Pendiente',
      };
    });

  return {
    preofertas: rawPreofertas,
    caficultores: rawCaficultores,
    fincas: rawFincas,
    lotes: rawLotes,
    tecnicos: rawTecnicos,
    visitas: [...pendientes, ...mappedVisitas],
  };
}

export const tecnicoData = {
  createInitialState: () => ({
    precintos: [],
    precintosMeta: null,
    visitas: [],
    preofertas: [],
    caficultores: [],
    fincas: [],
    lotes: [],
    tecnicos: [],
  }),
  endpoints: {
    rawInspecciones: { url: '/inspecciones-campo', allPages: true, strictResponse: true },
    rawPreofertas: { url: '/preofertas', allPages: true, strictResponse: true },
    rawCaficultores: { url: '/caficultores', allPages: true, strictResponse: true },
    rawFincas: { url: '/fincas', allPages: true, strictResponse: true },
    rawLotes: '/lotes-cultivo',
    rawTecnicos: '/asistentes-tecnicos',
  },
  routes: { '/tecnico/precintos': ['rawPreofertas'] },
  allSources: ["rawInspecciones", "rawPreofertas", "rawCaficultores", "rawFincas", "rawLotes", "rawTecnicos"],
  select: selectTecnicoData,
};
