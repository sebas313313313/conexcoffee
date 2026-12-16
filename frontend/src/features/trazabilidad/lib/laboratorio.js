export function perfilPublico(catacion,mode='valoracion') {
  const max=mode==='intensidad'?15:9;
  const perfil=catacion?.perfil_sensorial?.[mode];
  const disponible=catacion?.estado==='COMPLETA' && Array.isArray(perfil) && perfil.length>=3
    && perfil.every(axis=>axis.value!=null && typeof axis.value==='number' && Number.isFinite(axis.value) && axis.value>=1 && axis.value<=max);
  return {disponible,max,datos:disponible?Object.fromEntries(perfil.map(axis=>[axis.label,axis.value])):{}};
}
