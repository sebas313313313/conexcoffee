import { useRef,useState } from 'react';
import toast from 'react-hot-toast';
import { ModalBase } from '@/components/modals';
import { useBroker } from '@/hooks/useBroker';
import { getErrorMessage } from '@/lib/httpErrors.js';
import PrecintoCamera from '@/features/tecnico/components/PrecintoCamera';
import { number } from '../lib/format';
import { receiptPayload } from '../lib/muestras';

export default function BrokerRecepcionQrModal({onClose}) {
  const {registrarRecepcionMuestra}=useBroker();
  const [camera,setCamera]=useState(true),[codigo,setCodigo]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  const receive=async value=>{
    if(lock.current)return;lock.current=true;setCamera(false);setBusy(true);setError('');
    try {
      const result=await registrarRecepcionMuestra(receiptPayload({codigo_qr:value}));
      toast.success(`Bolsa recibida · ${result.codigo_preoferta} · ${number(result.peso_recibido_gramos/1000)} kg`);onClose();
    }catch(failure){setError(getErrorMessage(failure));}
    finally{lock.current=false;setBusy(false);}
  };
  return <ModalBase isOpen onClose={()=>{if(!busy)onClose();}} title="Recibir bolsa por QR" size="lg">
    <div className="space-y-4"><p className="text-sm text-surface-600">Escanea el QR de la bolsa recibida con su precinto intacto. Se registrarán el café, el peso del envío y la hora de recepción automáticamente.</p>
      {camera && <PrecintoCamera title="Leer QR de la muestra comercial" onDetected={receive} onClose={()=>setCamera(false)} />}
      {!camera && !busy && <button type="button" onClick={()=>{setError('');setCamera(true);}} className="rounded-xl border border-surface-200 px-4 py-2 text-sm font-semibold">Abrir cámara</button>}
      {busy && <p role="status" className="text-sm">Validando el envío y registrando la recepción…</p>}
      <form onSubmit={event=>{event.preventDefault();void receive(codigo);}} className="space-y-2"><label className="block text-sm font-semibold">QR leído con lector externo o enlace del QR<input required disabled={busy} value={codigo} onChange={event=>setCodigo(event.target.value)} placeholder="Lectura del QR de la bolsa" className="mt-1 block w-full rounded-xl border border-surface-200 px-3 py-2 font-mono text-xs" /></label><button disabled={busy || !codigo.trim()} className="rounded-xl bg-brand-terracota px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Recibir bolsa</button></form>
      {error && <p role="alert" className="rounded-xl bg-danger-50 p-3 text-sm text-danger-700">{error}</p>}
    </div>
  </ModalBase>;
}
