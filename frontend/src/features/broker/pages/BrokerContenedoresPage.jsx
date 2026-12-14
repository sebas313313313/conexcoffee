import { useBroker } from '@/hooks/useBroker';
import BrokerDataView from '../components/BrokerDataView';
import { date, number, stateLabel } from '../lib/format';
export default function BrokerContenedoresPage() {
  const { contenedores } = useBroker();
  return <BrokerDataView title="Contenedores asignados" description="Contenedores asignados a tu cuenta, carga consolidada y fechas registradas por la empresa." rows={contenedores} columns={[
    {label:'Contenedor',value:r=>r.codigo_contenedor},{label:'Destino',value:r=>r.pais_destino},
    {label:'Puerto',value:r=>r.puerto_destino},{label:'Estado',value:r=>stateLabel(r.estado)},
    {label:'Carga (kg)',value:r=>number(r.kilos_carga)},{label:'Capacidad (kg)',value:r=>number(r.capacidad_total_kg)},
    {label:'Arribo estimado',value:r=>date(r.fecha_estimada_arribo)},
  ]} empty="Aún no tienes contenedores asignados.">
    {contenedores.map(container=><details key={container.id} className="rounded-xl border border-surface-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-semibold">{container.codigo_contenedor} · Carga y fechas</summary>
      <dl className="my-3 grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-surface-500">Puerto de origen</dt><dd>{container.puerto_embarque_colombia || 'Sin registrar'}</dd></div><div><dt className="text-surface-500">Zarpe real</dt><dd>{date(container.fecha_real_zarpe)}</dd></div><div><dt className="text-surface-500">Arribo real</dt><dd>{date(container.fecha_real_arribo)}</dd></div></dl>
      {container.alerta_calidad && <p className="mb-3 text-sm text-danger-700">La empresa debe revisar la calidad de la carga asignada.</p>}
      <ul className="space-y-2 text-sm">{(container.ofertas_asignadas || []).map(item=><li key={item.id}>{item.codigo} · {item.variedad || 'Variedad sin registrar'} · {number(item.peso_kg)} kg · {number(item.sacos)} sacos de {number(item.empaqueKg)} kg</li>)}</ul>
      {!container.ofertas_asignadas?.length && <p className="text-sm text-surface-500">Todavía no tiene café asignado.</p>}
    </details>)}
  </BrokerDataView>;
}
