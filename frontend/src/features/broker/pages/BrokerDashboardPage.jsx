import { Link } from 'react-router-dom';
import { useBroker } from '@/hooks/useBroker';
import { usd } from '../lib/format';
import NegociacionesTable from '../components/NegociacionesTable';
export default function BrokerDashboardPage() {
 const { contenedores, ofertasLibres, ventas, compradores, loading, error, refetch }=useBroker();
 if(loading)return <p role="status" className="p-6 text-sm text-surface-600">Cargando tu panel…</p>;
 if(error)return <div role="alert" className="space-y-3 rounded-xl bg-danger-50 p-5 text-danger-700"><p>{error}</p><button type="button" onClick={refetch} className="font-semibold underline">Reintentar</button></div>;
 const total=ventas.reduce((sum,row)=>sum+Number(row.monto_total_usd ?? 0),0);
 return <div className="space-y-6"><header><h1 className="text-2xl font-extrabold text-surface-900">Panel del broker</h1><p className="mt-1 text-sm text-surface-600">Información de tu empresa y de los contenedores que te han asignado.</p></header>
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
   {label:'Contenedores asignados',value:contenedores.length,path:'contenedores'},
   {label:'Ofertas para consulta',value:ofertasLibres.length,path:'ofertas'},
   {label:'Valor de pedidos vigentes',value:usd(total),path:'ventas'},
   {label:'Compradores vinculados',value:compradores.length,path:'compradores'},
  ].map(item=><Link key={item.path} to={'/broker/'+item.path} className="space-y-2 rounded-2xl border border-surface-200 bg-white p-5 hover:border-brand-terracota"><p className="text-sm text-surface-600">{item.label}</p><strong className="block text-2xl text-surface-900">{item.value}</strong></Link>)}</div>
  <p className="rounded-xl bg-surface-50 p-4 text-sm text-surface-600">El valor de pedidos corresponde al importe contratado; no representa un pago recibido ni una comisión liquidada.</p>
  <NegociacionesTable />
 </div>;
}
