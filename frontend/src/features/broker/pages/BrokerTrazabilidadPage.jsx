import { pedidoEstadoLabel } from '@/lib/estadosPedido';
import { useBroker } from '@/hooks/useBroker';
import BrokerDataView from '../components/BrokerDataView';
import { number, usd, date } from '../lib/format';
import BrokerPedidoAcciones from '../components/BrokerPedidoAcciones';
import { envioPedidoLabel } from '../lib/pedidos';
export default function BrokerTrazabilidadPage() {
 const { negociaciones }=useBroker();
 return <BrokerDataView title="Pedidos y trazabilidad" description="Pedidos vinculados a tus contenedores. Los importes de anticipo y saldo son los pactados en el pedido; el estado muestra el avance registrado." rows={negociaciones} empty="Todavía no hay pedidos asignados a tus contenedores." columns={[
  {label:'Pedido',value:r=>r.codigo_pedido},{label:'Fecha',value:r=>date(r.fecha_pedido)},
  {label:'Comprador',value:r=>r.comprador_empresa},{label:'Contenedor',value:r=>r.codigo_contenedor},
  {label:'Café',value:r=>r.codigo_preoferta},{label:'Finca',value:r=>r.nombre_finca},
  {label:'Cantidad (kg)',value:r=>number(r.total_kilos)},{label:'Total',value:r=>usd(r.monto_total_usd)},
  {label:'Anticipo pactado',value:r=>usd(r.monto_anticipo_usd)},{label:'Saldo pactado',value:r=>usd(r.monto_saldo_usd)},
  {label:'Estado de pago',value:r=>pedidoEstadoLabel(r.estado)},
  {label:'Saldo pendiente confirmado',value:r=>usd(r.saldo_pendiente_confirmado_usd)},
  {label:'Envío local',value:envioPedidoLabel},
 ]} renderActions={pedido=><BrokerPedidoAcciones pedido={pedido} />} />;
}
