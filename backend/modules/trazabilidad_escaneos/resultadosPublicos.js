const axes={
  valoracion:[['Fragancia','afectivaFragancia'],['Aroma','afectivaAroma'],['Sabor','afectivoSabor'],['Residual','afectivoSaborResidual'],
    ['Acidez','afectivoAcidez'],['Dulzor','afectivoDulzor'],['Boca','afectivoBoca'],['Global','afectivoGlobal']],
  intensidad:[['Fragancia','intensidadFragancia'],['Aroma','intensidadAroma'],['Sabor','intensidadSabor'],['Residual','intensidadSaborResidual'],
    ['Acidez','intensidadAcidez'],['Dulzor','intensidadDulzor'],['Boca','intensidadBoca']],
};
const numeric=(value,min,max)=>value==null || value==='' || typeof value==='boolean'
  || !Number.isFinite(Number(value)) || Number(value)<min || Number(value)>max ? null:Number(value);
const mean=values=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;

// Solo publica el resultado agregado del panel completo; nunca devuelve hojas, IDs ni notas privadas.
export function resultadosPublicos(analisisFisico,hojas=[]) {
  const asignadas=Array.isArray(hojas)?hojas:[];
  const completas=asignadas.filter(hoja=>numeric(hoja?.puntaje_sca,0,100)!==null);
  const final=asignadas.length>0 && completas.length===asignadas.length;
  const catacion={estado:final?'COMPLETA':asignadas.length?'EN_PROCESO':'PENDIENTE',
    catadores_total:asignadas.length,catadores_completados:completas.length,puntaje_sca:null,perfil_sensorial:null};
  if(final) {
    catacion.puntaje_sca=mean(completas.map(hoja=>Number(hoja.puntaje_sca)));
    const grupos=completas.map(hoja=>{
      const groups=new Map();
      if(hoja.detalle_evaluacion?.version===2 && Array.isArray(hoja.detalle_evaluacion.grupos)) {
        for(const grupo of hoja.detalle_evaluacion.grupos)if(Number.isInteger(grupo?.numero) && grupo.numero>=1 && grupo.numero<=5 && !groups.has(grupo.numero))groups.set(grupo.numero,grupo);
      }
      return [...groups.values()];
    });
    const perfil={};
    for(const [mode,attributes] of Object.entries(axes)) {
      const max=mode==='valoracion'?9:15;
      // Promedia los grupos por catador antes de promediar el panel, igual que el informe de empresa.
      perfil[mode]=attributes.map(([label,key])=>({label,value:mean(grupos.map(groups=>
        mean(groups.map(group=>numeric(group.respuestas?.[key],1,max)).filter(value=>value!==null))).filter(value=>value!==null))}));
    }
    const descriptores=new Map();
    for(const groups of grupos)for(const group of groups)for(const campo of ['descriptoresFragancia','descriptoresSabor']) {
      const values=group.respuestas?.[campo];
      if(Array.isArray(values))for(const value of values)if(typeof value==='string' && value.trim()) {
        const clean=value.trim().slice(0,120);
        const key=clean.toLocaleLowerCase('es');
        if(descriptores.size<30 && !descriptores.has(key))descriptores.set(key,clean);
      }
    }
    perfil.descriptores=[...descriptores.values()];catacion.perfil_sensorial=perfil;
  }
  return {analisis_fisico:analisisFisico||null,catacion};
}
