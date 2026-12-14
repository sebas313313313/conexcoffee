import { useState } from 'react';
import BrokerOfertaDetalleModal from '../components/BrokerOfertaDetalleModal';
import { useBroker } from '@/hooks/useBroker';
import BrokerDataView from '../components/BrokerDataView';
import { number, usd } from '../lib/format';
export default function BrokerOfertasPage() {
 const { ofertasLibres }=useBroker();
 const [selected,setSelected]=useState(null);
 return <><BrokerDataView title="Ofertas de café" description="Ofertas libres vigentes y cafés vinculados a tu empresa. Consulta la ficha completa y contacta a la empresa por tus canales habituales." rows={ofertasLibres} empty="No hay ofertas libres ni cafés de tu empresa disponibles para consulta." renderActions={row=><button type="button" onClick={()=>setSelected(row)} className="whitespace-nowrap font-semibold text-brand-terracota underline">Ver ficha completa</button>} columns={[
  {label:'Oferta',value:r=>r.codigo_preoferta},{label:'Origen',value:r=>r.alcance==='LIBRE'?'Libre':'Empresa vinculada'},
  {label:'Estado',value:r=>r.estado_flujo},{label:'Variedad',value:r=>r.variedad},
  {label:'Finca',value:r=>r.nombre_finca},{label:'Productor',value:r=>r.caficultor},
  {label:'SCA',value:r=>number(r.resultado_catacion)},{label:'Precio de venta / kg',value:r=>r.tipo_registro==='OFERTA_PUBLICADA'?usd(r.precio_kg_usd):'Pendiente de publicación'},
  {label:'Sacos disponibles',value:r=>number(r.sacos_disponibles)},
  {label:'Empaque (kg)',value:r=>number(r.empaque_kg ?? r.empaque_publicado_kg)},
  {label:'Publicación',value:r=>r.tipo_registro==='OFERTA_PUBLICADA'?'Publicada':'Preoferta'},
 ]} />{selected && <BrokerOfertaDetalleModal key={selected.id} oferta={selected} onClose={()=>setSelected(null)} />}</>;
}
