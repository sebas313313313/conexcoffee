export function initialFincaEdition(finca) {
  const cover=finca.foto_portada_url ?? finca.logoUrl ?? null;
  const images=[...new Set([...(Array.isArray(finca.imagenes)?finca.imagenes:[]),...(cover?[cover]:[])])];
  return {
    nombre_finca: finca.nombre_finca ?? finca.nombre ?? '',
    departamento: finca.departamento ?? '', municipio: finca.municipio ?? '', vereda: finca.vereda ?? '',
    latitud: finca.latitud ?? '', longitud: finca.longitud ?? '',
    altitud_msnm: finca.altitud_msnm ?? finca.altura ?? '',
    area_total_hectareas: finca.area_total_hectareas ?? finca.areaTotal ?? '',
    area_cafe_hectareas: finca.area_cafe_hectareas ?? finca.areaCafe ?? '',
    area_otros_cultivos_hectareas: finca.area_otros_cultivos_hectareas ?? finca.areaOtrosCultivos ?? 0,
    area_protegida_hectareas: finca.area_protegida_hectareas ?? finca.areaConservacion ?? 0,
    tipo_manejo: finca.tipo_manejo ?? 'CONVENCIONAL', historia_familiar: finca.historia_familiar ?? '',
    imagenes:images, foto_portada_url:images.includes(cover)?cover:images[0] || null,
  };
}

export function fincaEditionPayload(form) {
  const payload = { ...form, nombre_finca: form.nombre_finca.trim(), vereda: form.vereda.trim() };
  if (!payload.nombre_finca || !payload.vereda) throw new Error('El nombre de la finca y la vereda son obligatorios.');
  for (const field of ['area_total_hectareas','area_cafe_hectareas','area_otros_cultivos_hectareas','area_protegida_hectareas','altitud_msnm']) {
    const value = Number(form[field]);
    if (form[field] === '' || !Number.isFinite(value)) throw new Error('Completa las áreas y la altura con valores válidos.');
    payload[field] = value;
  }
  const areas = [payload.area_cafe_hectareas,payload.area_otros_cultivos_hectareas,payload.area_protegida_hectareas];
  if (payload.area_total_hectareas <= 0 || areas.some(value=>value<0) || areas.reduce((a,b)=>a+b,0)>payload.area_total_hectareas+0.000001) throw new Error('La suma de café, otros cultivos y conservación no puede superar el área total.');
  for (const field of ['latitud','longitud']) payload[field] = form[field] === '' ? null : Number(form[field]);
  return payload;
}
