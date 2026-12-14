import { pedidoEstadoLabel } from '@/lib/estadosPedido';
import { useBroker } from '@/hooks/useBroker';
import BrokerDataView from './BrokerDataView';
import { usd } from '../lib/format';
import BrokerPedidoAcciones from './BrokerPedidoAcciones';
import { envioPedidoLabel } from '../lib/pedidos';
export default function NegociacionesTable() {
 const { negociaciones }=useBroker();
 return <BrokerDataView title="Pedidos asignados" description="Pedidos de tus contenedores y su estado actual." rows={negociaciones} columns={[
 {label:'Pedido',value:r=>r.codigo_pedido},{label:'Comprador',value:r=>r.comprador_empresa},
 {label:'Contenedor',value:r=>r.codigo_contenedor},{label:'Importe',value:r=>usd(r.monto_total_usd)},
 {label:'Estado de pago',value:r=>pedidoEstadoLabel(r.estado)},
 {label:'Envío local',value:envioPedidoLabel},
 ]} renderActions={pedido=><BrokerPedidoAcciones pedido={pedido} />} />;
}
