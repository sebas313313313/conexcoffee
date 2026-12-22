export function areasFincaPayload(form) {
  const factor = form.unidadArea === 'Metros cuadrados (m²)' ? 1 / 10000 : 1;
  const result = {};
  for (const [field, value, required] of [
    ['area_total_hectareas', form.areaTotal, true],
    ['area_otros_cultivos_hectareas', form.areaOtrosCultivos, false],
    ['area_protegida_hectareas', form.areaConservacion, false],
  ]) {
    const area = Number(value) * factor;
    if ((required && (value == null || String(value).trim() === '')) || !Number.isFinite(area) || area < (required ? 0.01 : 0) || area > 9999.99) {
      throw new Error('Registra un área total válida y áreas de otros cultivos y conservación que no sean negativas.');
    }
    result[field] = Math.round(area * 100) / 100;
  }
  if (result.area_otros_cultivos_hectareas + result.area_protegida_hectareas > result.area_total_hectareas + 0.000001) {
    throw new Error('Las áreas de otros cultivos y conservación no pueden superar el área total de la finca.');
  }
  return result;
}
