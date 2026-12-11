export const sensoryAxes = {
  valoracion: [
    ['Fragancia','afectivaFragancia'], ['Aroma','afectivaAroma'], ['Sabor','afectivoSabor'],
    ['Residual','afectivoSaborResidual'], ['Acidez','afectivoAcidez'], ['Dulzor','afectivoDulzor'],
    ['Boca','afectivoBoca'], ['Global','afectivoGlobal'],
  ],
  intensidad: [
    ['Fragancia','intensidadFragancia'], ['Aroma','intensidadAroma'], ['Sabor','intensidadSabor'],
    ['Residual','intensidadSaborResidual'], ['Acidez','intensidadAcidez'],
    ['Dulzor','intensidadDulzor'], ['Boca','intensidadBoca'],
  ],
};
const numeric = (value, min, max) => value == null || value === '' || typeof value === 'boolean'
  || !Number.isFinite(Number(value)) || Number(value) < min || Number(value) > max ? null : Number(value);
const mean = values => values.length ? values.reduce((sum,value)=>sum+value,0)/values.length : null;

/** Promedia por catador primero, para que cada hoja tenga el mismo peso en el perfil. */
export function summarizeSensory(tasters = [], mode = 'valoracion') {
  const axes = sensoryAxes[mode] || sensoryAxes.valoracion;
  const max = mode === 'intensidad' ? 15 : 9;
  const min = 1;
  const completed = tasters.filter(taster => numeric(taster.puntaje_sca,0,100) !== null);
  const sheets = completed.map(taster => {
    const detail = taster.detalle_evaluacion;
    const byNumber = new Map();
    if (detail?.version === 2 && Array.isArray(detail.grupos)) {
      for(const group of detail.grupos) {
        if(Number.isInteger(group?.numero) && group.numero>=1 && group.numero<=5 && !byNumber.has(group.numero)) byNumber.set(group.numero,group);
      }
    }
    return { taster, groups: [...byNumber.values()] };
  });
  const profile = axes.map(([label,key]) => {
    const perTaster = sheets.map(sheet => mean(sheet.groups.map(group => numeric(group.respuestas?.[key],min,max)).filter(value=>value!==null))).filter(value=>value!==null);
    return { label, value:mean(perTaster), count:perTaster.length };
  });
  const groups = Array.from({length:5},(_,index)=>{
    const scores = sheets.map(sheet=>numeric(sheet.groups.find(group=>group.numero===index+1)?.puntuacion,0,100)).filter(value=>value!==null);
    return { number:index+1, value:mean(scores), count:scores.length };
  });
  const descriptors = new Map();
  for(const sheet of sheets) for(const group of sheet.groups) {
    for(const field of ['descriptoresFragancia','descriptoresSabor']) {
      const entries=group.respuestas?.[field];
      if(Array.isArray(entries))for(const entry of entries) {
        if(typeof entry==='string' && entry.trim()) descriptors.set(entry.trim().toLocaleLowerCase('es'),entry.trim());
      }
    }
  }
  return { profile, groups, max, descriptors:[...descriptors.values()],
    completedCount:completed.length, detailedCount:sheets.filter(sheet=>sheet.groups.length).length,
    canDraw:profile.every(axis=>axis.value!==null), hasGroups:groups.some(group=>group.value!==null) };
}
