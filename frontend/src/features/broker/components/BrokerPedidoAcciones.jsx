import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui';
import { ModalBase } from '@/components/modals';
import { useBroker } from '@/hooks/useBroker';
import { getErrorMessage } from '@/lib/httpErrors.js';
import { date, usd } from '../lib/format';
import { pedidoInactivo, entregaHabilitada, envioPedidoLabel, movimientoPedidoPayload } from '../lib/pedidos';

const ahoraLocal = () => {
  const now=new Date();
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
};

function MovimientoModal({pedido,onClose}) {
  const {registrarEnvioPedido,registrarEntregaPedido}=useBroker();
  const envio=pedido.envio_local;
  const entregado=envio?.estado==='ENTREGADO';
  const [values,setValues]=useState(() => ({empresa_courier:'',numero_guia_rastreo:'',
    destinatario:pedido.comprador_empresa||'',direccion_entrega:pedido.direccion_entrega||'',
    ciudad:pedido.ciudad_entrega||'',pais:pedido.pais_entrega||pedido.pais_destino||'',
    fecha_envio:ahoraLocal(),fecha_entrega:ahoraLocal(),recibido_por:'',observaciones_envio:'',observaciones_entrega:''}));
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const disabled=saving || pedidoInactivo(pedido) || (envio && !entregaHabilitada(pedido));
  const field=(name,label,max,type='text') => <label key={name} className="block text-sm font-semibold">{label}
    <input required type={type} maxLength={max} value={values[name]} disabled={saving}
      onChange={event=>setValues(current=>({...current,[name]:event.target.value}))}
      className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" />
  </label>;
  const submit=async event=>{
    event.preventDefault();if(disabled)return;setSaving(true);setError('');
    try {
      const payload=movimientoPedidoPayload(values,Boolean(envio));
      await (envio?registrarEntregaPedido:registrarEnvioPedido)(pedido.id,payload);
      toast.success(envio?'Entrega registrada':'Envío registrado');onClose();
    } catch (err) {setError(getErrorMessage(err));}
    finally {setSaving(false);}
  };
  return <ModalBase isOpen onClose={()=>{if(!saving)onClose();}} title={`${pedido.codigo_pedido} · ${entregado?'Entrega registrada':envio?'Registrar entrega':'Registrar envío'}`}>
    <div className="space-y-4">
      <p className="text-sm">Pagos exitosos confirmados: <strong>{usd(pedido.monto_pagado_confirmado_usd)}</strong> · Saldo pendiente: <strong>{usd(pedido.saldo_pendiente_confirmado_usd)}</strong></p>
      <p className="rounded-lg bg-surface-50 p-3 text-sm">La entrega requiere el pago completo confirmado en el sistema. Registrar el envío no confirma el pago ni la entrega.</p>
      {envio && <dl className="grid gap-2 rounded-lg border border-surface-200 p-3 text-sm sm:grid-cols-2">
        {[['Seguimiento',envioPedidoLabel(pedido)],['Transportadora',envio.empresa_courier],['Guía',envio.numero_guia_rastreo],
          ['Destinatario',envio.destinatario],['Dirección',[envio.direccion_entrega,envio.ciudad,envio.pais].join(', ')],
          ['Fecha de envío',date(envio.fecha_envio)],['Observaciones del envío',envio.observaciones_envio],
          ...(entregado?[['Fecha de entrega',date(envio.fecha_entrega)],['Recibió',envio.recibido_por],['Observaciones de entrega',envio.observaciones_entrega]]:[])
        ].map(([label,value])=><div key={label}><dt className="text-surface-500">{label}</dt><dd className="break-words font-medium">{value||'Sin registrar'}</dd></div>)}
      </dl>}
      {!entregado && <form onSubmit={submit} className="space-y-3">
        {envio ? <>{field('fecha_entrega','Fecha y hora de entrega',undefined,'datetime-local')}{field('recibido_por','Nombre de quien recibió',150)}</>
          : <>{field('empresa_courier','Transportadora',100)}{field('numero_guia_rastreo','Número de guía',100)}
            {field('destinatario','Destinatario',150)}{field('direccion_entrega','Dirección de entrega',400)}
            <div className="grid gap-3 sm:grid-cols-2">{field('ciudad','Ciudad',100)}{field('pais','País',80)}</div>
            {field('fecha_envio','Fecha y hora de envío',undefined,'datetime-local')}</>}
        <label className="block text-sm font-semibold">Observaciones (opcional)
          <textarea maxLength={2000} disabled={saving} value={values[envio?'observaciones_entrega':'observaciones_envio']}
            onChange={event=>setValues(current=>({...current,[envio?'observaciones_entrega':'observaciones_envio']:event.target.value}))}
            className="mt-1 w-full rounded-lg border border-surface-200 p-2 font-normal" />
        </label>
        {envio && !pedido.pago_completo_confirmado && <p role="alert" className="text-sm text-danger-700">Entrega bloqueada: falta confirmar el pago completo del pedido.</p>}
        {pedidoInactivo(pedido) && <p role="alert" className="text-sm text-danger-700">El pedido está cancelado, reembolsado o sustituido.</p>}
        {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cerrar</Button>
          <Button type="submit" disabled={Boolean(disabled)} loading={saving}>{envio?'Confirmar entrega':'Registrar envío'}</Button></div>
      </form>}
      {entregado && <Button variant="outline" onClick={onClose}>Cerrar</Button>}
    </div>
  </ModalBase>;
}

export default function BrokerPedidoAcciones({pedido}) {
  const [open,setOpen]=useState(false);
  return <><Button size="sm" variant="outline" disabled={!pedido.envio_local && pedidoInactivo(pedido)} onClick={()=>setOpen(true)}>
    {pedido.envio_local ? pedido.envio_local.estado==='ENTREGADO'?'Ver entrega':'Ver envío / registrar entrega':'Registrar envío'}
  </Button>{open && <MovimientoModal pedido={pedido} onClose={()=>setOpen(false)} />}</>;
}
