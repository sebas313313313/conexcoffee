export const mallasFisicas=[0,12,13,14,15,16,17,18];

export function calcularGranulometria(datos,anterior={}) {
  anterior=anterior||{};
  const base=Number(datos.almendra_sana||0);
  const detail=anterior.detalleAnalisisFisico??anterior.detalle_analisis_fisico??{};
  // Las hojas anteriores usaban la muestra inicial: conserva sus gramos al abrirlas.
  const baseOriginal=detail.base_granulometria==='ALMENDRA_SANA'?Number(detail.almendra_sana||0)
    :Number(anterior.peso_muestra_analizada_gramos??anterior.pesoNum??datos.peso_muestra_analizada_gramos??0);
  const pesoMalla=malla=>datos[`malla_${malla}_g`]??(anterior[`malla_${malla}_porcentaje`]==null?'':
    Number((Number(anterior[`malla_${malla}_porcentaje`])*baseOriginal/100).toFixed(2)));
  const tieneDetalleMenor=[0,12,13].some(malla=>datos[`malla_${malla}_g`]!=null);
  const pesoMenorSinDesglose=tieneDetalleMenor?0:Number(anterior.menor_malla_14_porcentaje??0)*baseOriginal/100;
  const pesoRegistrado=mallasFisicas.reduce((sum,malla)=>sum+Number(pesoMalla(malla)),pesoMenorSinDesglose);
  return {base,pesoMalla,pesoMenorSinDesglose,pesoRegistrado,
    porcentaje:gramos=>base>0?Number(gramos)*100/base:0,exceso:pesoRegistrado>base+0.04};
}
