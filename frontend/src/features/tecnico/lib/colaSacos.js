const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const pesoSacoValido=(value,max=999.99)=>Number.isFinite(Number(value)) && Number(value)>0 && Number(value)<=max
  && Math.abs(Number(value)*100-Math.round(Number(value)*100))<0.000001;
export function clavePrecinto(value) {
  let code=typeof value==='string'?value.trim():'';
  if(/^https?:\/\//i.test(code)) {
    try {code=new URL(code).pathname.match(/^\/trazabilidad\/([0-9a-f-]{36})\/?$/i)?.[1]||'';}
    catch{return null;}
  }
  if(uuid.test(code))return code.toLowerCase();
  if(/^PX-/i.test(code) && uuid.test(code.slice(3)))return `PX-${code.slice(3).toLowerCase()}`;
  return null;
}

/** Cola acotada: conserva deduplicación durante toda la sesión y solo un POST en vuelo. */
export function crearColaSacos({guardar,onChange=()=>{},errorMessage=error=>error.message,maxPendientes=20}) {
  const items=new Map();
  let trabajando=false,aceptando=true,disposed=false;
  const waiters=[];
  const snapshot=()=>{
    const rows=[...items.values()];
    return {pendientes:rows.filter(row=>['PENDIENTE','VINCULANDO'].includes(row.estado)).length,
      vinculados:rows.filter(row=>row.estado==='VINCULADO').length,errores:rows.filter(row=>row.estado==='ERROR').length,
      fallidos:rows.filter(row=>row.estado==='ERROR').map(row=>({...row})),
      recientes:rows.slice(-20).reverse().map(row=>({...row}))};
  };
  const notify=()=>{if(!disposed)onChange(snapshot());};
  const run=async()=>{
    if(trabajando||disposed)return;
    trabajando=true;
    try {
      let item;
      while(!disposed && (item=[...items.values()].find(row=>row.estado==='PENDIENTE'))) {
        item.estado='VINCULANDO';notify();
        try {item.resultado=await guardar(item.codigo);item.estado='VINCULADO';item.error=null;}
        catch(error){item.estado='ERROR';item.error=errorMessage(error);}
        notify();
      }
    } finally {trabajando=false;while(waiters.length)waiters.shift()();}
  };
  return {
    snapshot,
    agregar(value) {
      if(!aceptando||disposed)return {aceptado:false,motivo:'CERRADA'};
      const key=clavePrecinto(value);
      if(!key)return {aceptado:false,motivo:'INVALIDO'};
      if(items.has(key))return {aceptado:false,motivo:'DUPLICADO'};
      if(snapshot().pendientes>=maxPendientes)return {aceptado:false,motivo:'LLENA'};
      items.set(key,{codigo:key,estado:'PENDIENTE'});notify();void run();
      return {aceptado:true};
    },
    reintentar(key) {
      const item=items.get(key);
      if(!aceptando||disposed||!item||item.estado!=='ERROR'||snapshot().pendientes>=maxPendientes)return false;
      item.estado='PENDIENTE';item.error=null;notify();void run();return true;
    },
    async terminar() {
      aceptando=false;
      if(trabajando)await new Promise(resolve=>waiters.push(resolve));
      return snapshot();
    },
    dispose(){aceptando=false;disposed=true;},
  };
}
