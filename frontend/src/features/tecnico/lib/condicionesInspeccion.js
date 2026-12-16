export const inspectionConditions=[
 ['estibas_madera_presentes','Estibas de madera o polietileno presentes','El café está separado del suelo y de las paredes.'],
 ['lugar_limpio_ventilado','Espacio limpio, seco y ventilado','Sin olores externos, agroquímicos, animales ni fuentes de humedad.'],
 ['empaque_bolsa_hermetica','Uso de bolsa hermética','Empaque de barrera para proteger el café.'],
];
export function inspectionAssessment(conditions){
 const complete=inspectionConditions.every(([key])=>typeof conditions[key]==='boolean');
 const failed=inspectionConditions.filter(([key])=>conditions[key]===false).map(([,label])=>label);
 return {complete,failed,requiresNotes:failed.length>0 || ['SUBSANABLE','NO_CONFORME'].includes(conditions.resultado_inspeccion),
  result:failed.length>0?(conditions.resultado_inspeccion==='NO_CONFORME'?'NO_CONFORME':'SUBSANABLE'):(conditions.resultado_inspeccion || 'CONFORME')};
}
