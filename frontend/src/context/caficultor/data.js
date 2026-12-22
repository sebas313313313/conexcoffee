import {expandirMuestrasCatacion} from '../muestras/reuniones.js';
import { mapFinca, mapLote, mapPreoferta } from '../mappers.js';

export function selectCaficultorData({ rawCaficultores, rawFincas, rawVariedades, rawLotes, rawPreofertas, rawSesionesCatacion, rawEmpresaVinculada = [] }) {
  rawSesionesCatacion=expandirMuestrasCatacion(rawSesionesCatacion);
  const mappedFincas = rawFincas.map((f) =>
    mapFinca(f, { caficultores: rawCaficultores, lotes: rawLotes })
  );
  const mappedLotes = rawLotes.map((l) =>
    mapLote(l, { fincas: rawFincas, variedades: rawVariedades })
  );
  const mappedPreofertas = rawPreofertas.map((p) => {
    const mapped = mapPreoferta(p, {
      caficultores: rawCaficultores,
      fincas: rawFincas,
      lotes: rawLotes,
      variedades: rawVariedades,
      sesiones: rawSesionesCatacion,
    });
    return {
      ...mapped,
      estado: mapped.estadoCaficultor,
    };
  });
  const mappedOfertas = mappedPreofertas.filter(p => ['OFERTA_PUBLICADA','CONTRATADA'].includes(p.rawEstado)).map((p) => ({
    ...p,
    estado: p.estadoOferta,
  }));

  return {
    empresaVinculada: rawEmpresaVinculada[0] ?? null,
    caficultores: rawCaficultores,
    variedades: rawVariedades,
    fincas: mappedFincas,
    lotes: mappedLotes,
    preofertas: mappedPreofertas,
    ofertas: mappedOfertas,
  };
}

export const caficultorData = {
  createInitialState: () => ({
    empresaVinculada: null,
    fincas: [],
    lotes: [],
    preofertas: [],
    ofertas: [],
    variedades: [],
    caficultores: [],
  }),
  endpoints: {
    rawEmpresaVinculada: { url: '/fincas/empresa-vinculada', strictResponse: true },
    rawCaficultores: '/caficultores',
    rawFincas: { url: '/fincas', allPages: true, strictResponse: true },
    rawVariedades: '/variedades-cafe',
    rawLotes: '/lotes-cultivo',
    rawPreofertas: '/preofertas',
    rawSesionesCatacion: '/sesiones-catacion',
  },
  routes: {
    '/caficultor/fincas': ['rawCaficultores', 'rawFincas', 'rawLotes', 'rawEmpresaVinculada'],
    '/caficultor/lotes': ['rawCaficultores', 'rawFincas', 'rawLotes', 'rawVariedades', 'rawEmpresaVinculada'],
    '/caficultor/pre-ofertas': ['rawCaficultores', 'rawFincas', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades', 'rawEmpresaVinculada'],
    '/caficultor/ofertas': ['rawCaficultores', 'rawFincas', 'rawLotes', 'rawPreofertas', 'rawSesionesCatacion', 'rawVariedades', 'rawEmpresaVinculada'],
  },
  // La empresa es parte del perfil y debe seguir disponible al cambiar de pantalla.
  allSources: ["rawCaficultores", "rawFincas", "rawVariedades", "rawLotes", "rawPreofertas", "rawSesionesCatacion", "rawEmpresaVinculada"],
  select: selectCaficultorData,
};
