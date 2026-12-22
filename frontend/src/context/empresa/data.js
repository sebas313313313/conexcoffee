import {expandirMuestrasCatacion} from '../muestras/reuniones.js';
import { mapCaficultor, mapFinca, mapLote, mapPreoferta, mapTecnico, mapLaboratorio, mapBroker, mapMuestraYAnalisisFisico, mapContenedor } from '../mappers.js';

import { crearDetalleSensorial, vincularFichaMuestra } from '../muestras/detalle.js';

export function selectEmpresaData({ rawCaficultores, rawEmpresas, rawTecnicos, rawLaboratorios, rawBrokers, rawFincas, rawVariedades, rawLotes, rawPreofertas, rawEvaluacionesFisicas, rawSesionesCatacion, rawContenedores, rawInspecciones, rawHojasMuestras = [],rawTrillas=[],rawComprasOfertas=[] }) {
  rawSesionesCatacion=expandirMuestrasCatacion(rawSesionesCatacion);
  const mappedFincas = rawFincas.map((f) =>
    mapFinca(f, { caficultores: rawCaficultores, lotes: rawLotes })
  );
  const mappedLotes = rawLotes.map((l) =>
    mapLote(l, { fincas: rawFincas, variedades: rawVariedades })
  );
  const mappedCaficultores = rawCaficultores.map((c) =>
    mapCaficultor(c, { fincas: rawFincas, empresas: rawEmpresas })
  );
  const mappedTecnicos = rawTecnicos.map((t) =>
    mapTecnico(t, { inspecciones: rawInspecciones })
  );
  const mappedLaboratorios = rawLaboratorios.map((l) =>
    mapLaboratorio(l, {
      evalFisicas: rawEvaluacionesFisicas,
    })
  );
  const mappedBrokers = rawBrokers.map((b) =>
    mapBroker(b)
  );
  const mappedPreofertas = rawPreofertas.map((p) => {
    const mapped = mapPreoferta(p, {
      caficultores: rawCaficultores,
      fincas: rawFincas,
      lotes: rawLotes,
      variedades: rawVariedades,
      sesiones: rawSesionesCatacion,
      evalFisicas: rawEvaluacionesFisicas,
    });
    const tecnico = mappedTecnicos.find((t) => t.id === p.asistente_tecnico_id);
    const trilla=rawTrillas.find(t=>t.oferta_id===p.id);
    return {
      ...mapped,
      trilla,pesoTrilladoKg:Number(trilla?.excelso_kg||0),
      esAsignableContenedor:false,
      tecnico_asignado: tecnico ? `${tecnico.primer_nombre} ${tecnico.primer_apellido}` : null,
      estado: mapped.estadoEmpresa,
    };
  });
  const mappedOfertas = mappedPreofertas.filter((p) => ['OFERTA_PUBLICADA','CONTRATADA'].includes(p.rawEstado)).map((p) => ({
    ...p,
    estado: p.estadoOferta,
  }));
  const mappedOfertasLibres = mappedPreofertas.map((p) => ({
    ...p,
    estado: p.estadoLibre,
  }));
  const mappedMuestras = rawEvaluacionesFisicas.map((ev) => {
    const muestra = mapMuestraYAnalisisFisico(ev, {
      preofertas: rawPreofertas,
      caficultores: rawCaficultores,
      fincas: rawFincas,
      lotes: rawLotes,
      variedades: rawVariedades,
      laboratorios: rawLaboratorios,
      sesiones: rawSesionesCatacion,
    });
    return {
      ...muestra,
      fichaDetalle: vincularFichaMuestra({ ...ev, estado: muestra.estadoMuestraLab }, {
        preofertas: rawPreofertas, fincas: rawFincas, caficultores: rawCaficultores,
        variedades: rawVariedades, laboratorios: rawLaboratorios, inspecciones: rawInspecciones,
      }),
      detalleSensorial: crearDetalleSensorial(ev.id, rawSesionesCatacion, rawHojasMuestras),
    };
  });
  const mappedContenedores = rawContenedores.map((cnt) =>
    mapContenedor({ ...cnt, ofertas_asignadas: cnt.ofertas_asignadas ?? [] }, {
      preofertas: rawPreofertas,
      fincas: rawFincas,
      lotes: rawLotes,
      variedades: rawVariedades,
      caficultores: rawCaficultores,
      sesiones: rawSesionesCatacion,
    })
  );

  return {
    comprasOfertas:rawComprasOfertas.map(order=>({...order,id:order.id,codigo:order.codigo_preoferta,
      pesoTrilladoKg:Number(order.total_kilos),esAsignableContenedor:!order.contenedor_id&&order.estado_trilla==='consolidado'
        &&!['CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO'].includes(order.estado)})),
    fincas: mappedFincas,
    lotes: mappedLotes,
    variedades: rawVariedades,
    caficultores: mappedCaficultores,
    tecnicos: mappedTecnicos,
    laboratorios: mappedLaboratorios,
    brokers: mappedBrokers,
    preofertas: mappedPreofertas,
    ofertas: mappedOfertas,
    ofertasLibres: mappedOfertasLibres,
    muestras: mappedMuestras,
    contenedores: mappedContenedores,
  };
}

export const empresaData = {
  createInitialState: () => ({
    comprasOfertas: [],
    precintos: [],
    precintosMeta: null,
    brokers: [],
    caficultores: [],
    contenedores: [],
    laboratorios: [],
    muestras: [],
    preofertas: [],
    ofertas: [],
    ofertasLibres: [],
    tecnicos: [],
    fincas: [],
    lotes: [],
    variedades: [],
  }),
  endpoints: {
    rawComprasOfertas:{url:'/ofertas-publicas/compras',strictResponse:true},
    rawCaficultores: {url:'/caficultores',allPages:true,strictResponse:true},
    rawEmpresas: '/empresas-exportadoras',
    rawTecnicos: { url: '/asistentes-tecnicos', allPages: true, strictResponse: true },
    rawLaboratorios: { url: '/laboratorios', allPages: true, strictResponse: true },
    rawBrokers: {url:'/brokers',allPages:true,strictResponse:true},
    rawFincas: {url:'/fincas',allPages:true,strictResponse:true},
    rawVariedades: {url:'/variedades-cafe',allPages:true,strictResponse:true},
    rawLotes: {url:'/lotes-cultivo',allPages:true,strictResponse:true},
    rawPreofertas: { url: '/preofertas', allPages: true, strictResponse: true },
    rawEvaluacionesFisicas: '/evaluaciones-fisicas',
    rawSesionesCatacion: '/sesiones-catacion',
    rawContenedores: {url:'/contenedores-virtuales',allPages:true,strictResponse:true},
    rawTrillas:{url:'/trillas',strictResponse:true},
    rawInspecciones: '/inspecciones-campo',
    rawHojasMuestras: { url: '/hojas-catacion-cva', allPages: true },
  },
  routes: {
    '/empresa/configurar-oferta': [],
    '/empresa/ventas': [],
    '/empresa/trilla': [],
    '/empresa/precintos': ['rawTecnicos', 'rawInspecciones', 'rawBrokers', 'rawPreofertas'],
    '/empresa/brokers': ['rawBrokers'],
    '/empresa/caficultores': ['rawCaficultores', 'rawEmpresas', 'rawFincas', 'rawLotes'],
    '/empresa/laboratorios': ['rawEvaluacionesFisicas', 'rawLaboratorios'],
    '/empresa/tecnicos': ['rawInspecciones', 'rawTecnicos'],
    '/empresa/pre-ofertas': ['rawCaficultores', 'rawFincas', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawTecnicos', 'rawVariedades'],
    '/empresa/ofertas-libres': ['rawCaficultores', 'rawFincas', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
    '/empresa/ofertas': ['rawCaficultores', 'rawContenedores', 'rawFincas', 'rawInspecciones', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawTecnicos', 'rawVariedades'],
    '/empresa/muestras': ['rawCaficultores', 'rawEvaluacionesFisicas', 'rawFincas', 'rawHojasMuestras', 'rawInspecciones', 'rawLaboratorios', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades'],
    '/empresa/contenedores': ['rawComprasOfertas','rawBrokers', 'rawCaficultores', 'rawContenedores', 'rawFincas', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades','rawTrillas'],
  },
  allSources: ['rawCaficultores', 'rawEmpresas', 'rawTecnicos', 'rawLaboratorios', 'rawBrokers', 'rawFincas', 'rawVariedades', 'rawLotes', 'rawPreofertas', 'rawEvaluacionesFisicas', 'rawSesionesCatacion', 'rawContenedores', 'rawInspecciones'],
  select: selectEmpresaData,
};
