import { useEffect, useRef, useState } from 'react';
import PrecintoCamera from './PrecintoCamera';
import { crearColaSacos } from '../lib/colaSacos';
import { getErrorMessage } from '@/lib/httpErrors.js';

export default function LectorContinuoSacos({preofertaId,codigoPreoferta,peso,vincularSaco,onClose,onBusy}) {
  const [estado,setEstado]=useState({pendientes:0,vinculados:0,errores:0,recientes:[],fallidos:[]});
  const [camara,setCamara]=useState(true),[cerrando,setCerrando]=useState(false),[aviso,setAviso]=useState('');
  const cola=useRef(null),callbacks=useRef({vincularSaco,onBusy,onClose});
  const cierre=useRef(false);
  useEffect(()=>{callbacks.current={vincularSaco,onBusy,onClose};},[vincularSaco,onBusy,onClose]);
  useEffect(()=>{
    const queue=crearColaSacos({guardar:codigo=>callbacks.current.vincularSaco({token_qr_externo:codigo,preoferta_id:preofertaId,peso_neto_kg:Number(peso)},{continuo:true}),
      errorMessage:getErrorMessage,onChange:value=>{setEstado(value);callbacks.current.onBusy?.(value.pendientes>0);}});
    cola.current=queue;
    return ()=>{queue.dispose();cola.current=null;};
  },[preofertaId,peso]);
  const leer=value=>{
    const result=cola.current?.agregar(value);
    if(result?.aceptado)setAviso('QR añadido. Puedes pasar el siguiente saco.');
    else if(result?.motivo==='LLENA')setAviso('Hay 20 sacos pendientes. Mantén el QR frente a la cámara hasta que haya espacio.');
    else if(result?.motivo==='INVALIDO')setAviso('El código no corresponde a un QR externo de precinto.');
  };
  const terminar=async()=>{
    if(cierre.current)return;cierre.current=true;setCamara(false);setCerrando(true);
    await cola.current?.terminar();
    await callbacks.current.onClose();
  };
  const visibles=[...estado.fallidos,...estado.recientes.filter(item=>item.estado!=='ERROR')];
  return <section className="space-y-3 rounded-xl border border-brand-terracota bg-brand-tint p-3">
    <div><h3 className="font-bold text-surface-900">Vinculación continua de sacos</h3><p className="mt-1 text-sm text-surface-700">{codigoPreoferta||'Preoferta seleccionada'} · <strong>{peso} kg por saco</strong>. Cada QR se vincula automáticamente. Los códigos repetidos se omiten.</p></div>
    <div className="flex flex-wrap gap-3 text-sm" aria-live="polite"><span><strong>{estado.vinculados}</strong> vinculados</span><span><strong>{estado.pendientes}</strong> pendientes</span><span><strong>{estado.errores}</strong> con error</span></div>
    {camara && <PrecintoCamera title="Pasa los QR externos de los sacos" onDetected={leer} onClose={()=>setCamara(false)} />}
    {aviso && <p role="status" className="text-sm text-surface-700">{aviso}</p>}
    <div className="flex flex-wrap gap-2"><button type="button" disabled={cerrando} onClick={()=>setCamara(value=>!value)} className="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm disabled:opacity-50">{camara?'Pausar cámara':'Reanudar cámara'}</button>
      <button type="button" disabled={cerrando} onClick={terminar} className="rounded-lg bg-brand-terracota px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{cerrando?'Terminando registros pendientes…':'Terminar lectura'}</button></div>
    {visibles.length>0 && <ul className="max-h-52 divide-y divide-surface-200 overflow-y-auto rounded-lg bg-white p-2 text-xs">{visibles.map(item=><li key={item.codigo} className="space-y-1 py-2">
      <p className="break-all font-mono">{item.codigo}</p><p className={item.estado==='ERROR'?'text-danger-700':'text-surface-700'}>{item.estado==='VINCULADO'?`Vinculado · Saco #${item.resultado?.numero_saco_consecutivo}`:item.estado==='ERROR'?item.error:item.estado==='VINCULANDO'?'Guardando…':'En cola'}</p>
      {item.estado==='ERROR' && <button type="button" disabled={cerrando} onClick={()=>cola.current?.reintentar(item.codigo)} className="font-semibold text-brand-terracota underline">Reintentar este QR</button>}
    </li>)}</ul>}
    <p className="text-xs text-surface-600">Se muestran las últimas 20 lecturas y todos los errores pendientes. Espera la confirmación de vinculación; los registros aceptados se terminarán antes de cerrar.</p>
  </section>;
}
