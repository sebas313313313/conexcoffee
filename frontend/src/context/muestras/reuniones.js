export function expandirMuestrasCatacion(reuniones=[]) {
  return reuniones.flatMap(reunion=>(reunion.muestras||[]).map(muestra=>({
    ...reunion,...muestra,id:muestra.id,sesion_id:reunion.id,reunion_titulo:reunion.titulo,
    codigo_sesion:`${reunion.codigo_sesion}-M${muestra.numero_muestra}`,
    titulo:`${reunion.titulo} · Muestra ${muestra.numero_muestra}`,
    total_muestras:1,cantidad_participantes:reunion.catadores?.length??0,unido:true,
  })));
}
