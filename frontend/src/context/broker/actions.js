import axiosClient from '../../config/clienteAxios.js';
import toast from 'react-hot-toast';

// Consultas de detalle. Este contexto no expone mutaciones de ofertas.
export function createBrokerReadActions() {
  const consultarOferta = async (id, signal) => {
    const { data } = await axiosClient.get(`/broker-panel/ofertas/${encodeURIComponent(id)}`, { signal, strictResponse: true });
    return data;
  };
  return { consultarOferta };
}

export function createBrokerEventosActions(refetch) {
  const consultarEvento = async (id,signal) => {
    const {data}=await axiosClient.get(`/broker-panel/eventos/${encodeURIComponent(id)}`,{signal,strictResponse:true});
    return data;
  };
  const guardar = async (method,path,payload) => {
    const {data}=await axiosClient[method](`/broker-panel/eventos${path}`,payload,{strictResponse:true});
    try { await refetch(); }
    catch { toast.error('Los datos quedaron guardados. Actualiza para consultar los cambios.'); }
    return data;
  };
  return {
    consultarEvento,
    crearEvento: payload=>guardar('post','',payload),
    registrarAsistenteEvento: (id,payload)=>guardar('post',`/${encodeURIComponent(id)}/asistentes`,payload),
    actualizarAsistenciaEvento: (id,asistenteId,estado)=>guardar('patch',`/${encodeURIComponent(id)}/asistentes/${encodeURIComponent(asistenteId)}`,{estado}),
    cerrarEvento: (id,estado)=>guardar('patch',`/${encodeURIComponent(id)}/cierre`,{estado}),
  };
}

export function createBrokerPedidosActions(refetch) {
  const registrar = async (id,operacion,payload) => {
    const {data}=await axiosClient.post(`/broker-panel/pedidos/${encodeURIComponent(id)}/${operacion}`,payload,{strictResponse:true});
    try { await refetch(); }
    catch { toast.error('El movimiento quedó guardado. Actualiza para consultar el seguimiento.'); }
    return data;
  };
  return {
    registrarEnvioPedido: (id,payload) => registrar(id,'envio',payload),
    registrarEntregaPedido: (id,payload) => registrar(id,'entrega',payload),
  };
}

export function createBrokerMuestrasActions({ setMuestras, setEnviosMuestras }) {
  const cargarBancoMuestras = async () => {
    const [bank,shipments] = await Promise.all([
      axiosClient.get('/broker-panel/muestras',{strictResponse:true}),
      axiosClient.get('/broker-panel/muestras/envios',{strictResponse:true}),
    ]);
    setMuestras(bank.data); setEnviosMuestras(shipments.data);
  };
  const guardar = async (url,payload) => {
    const {data}=await axiosClient.post(url,payload,{strictResponse:true});
    try { await cargarBancoMuestras(); }
    catch { toast.error('El movimiento quedó guardado. Actualiza la vista para consultar el saldo y seguimiento actuales.'); }
    return data;
  };
  return {
    cargarBancoMuestras,
    registrarRecepcionMuestra: payload => guardar('/broker-panel/muestras/recepciones',payload),
    registrarEnvioMuestras: payload => guardar('/broker-panel/muestras/envios',payload),
    registrarEntregaMuestra: (id,payload) => guardar(`/broker-panel/muestras/envios/${encodeURIComponent(id)}/entrega`,payload),
  };
}
