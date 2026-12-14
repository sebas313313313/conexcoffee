import { pedidoEstadoLabel } from '@/lib/estadosPedido';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Button } from '@/components/ui';
import { ModalBase } from '@/components/modals';
import useAuthStore from '@/store/useAuthStore';
import { ROLES } from '@/lib/constants';
import { useOfertasPublicas } from '@/hooks/useOfertasPublicas';

function ComprarSacos({ oferta, onClose, onSave }) {
  const [sacos, setSacos] = useState('1');
  const [puerto, setPuerto] = useState('');
  const [saving, setSaving] = useState(false);
  const quantity = Number(sacos);
  const valid = Number.isSafeInteger(quantity) && quantity > 0 && quantity <= oferta.sacos_disponibles;
  const submit = async event => {
    event.preventDefault(); if (!valid || saving) return; setSaving(true);
    try { await onSave(oferta.id, quantity, puerto); onClose(); } catch { /* El provider informa el error. */ }
    finally { setSaving(false); }
  };
  return <ModalBase isOpen onClose={() => { if (!saving) onClose(); }} title={`Comprar sacos · ${oferta.codigo_preoferta}`}>
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-surface-600">Sacos de {oferta.empaque_kg} kg · {oferta.sacos_disponibles} disponibles · USD {oferta.precio_kg_usd}/kg.</p>
      <label className="block text-sm font-semibold">Cantidad de sacos
        <input type="number" required min="1" max={oferta.sacos_disponibles} step="1" value={sacos} onChange={event => setSacos(event.target.value)} className="mt-1 w-full rounded-lg border border-surface-200 p-2" />
      </label>
      <label className="block text-sm font-semibold">Puerto de destino
        <input required maxLength={50} value={puerto} onChange={event => setPuerto(event.target.value)} className="mt-1 w-full rounded-lg border border-surface-200 p-2" />
      </label>
      <p className="text-sm text-surface-600">El país de destino será el registrado en tu perfil de comprador.</p>
      <p className="font-semibold">{valid ? `${quantity * oferta.empaque_kg} kg · USD ${(quantity * oferta.empaque_kg * oferta.precio_kg_usd).toFixed(2)}` : 'Selecciona sacos enteros dentro del stock disponible.'}</p>
      <p className="text-sm text-surface-600">Se creará un pedido pendiente de anticipo del 30 %. El pago se gestiona en el flujo del pedido.</p>
      <div className="flex justify-end gap-3"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" loading={saving} disabled={!valid || !puerto.trim()}>Confirmar compra</Button></div>
    </form>
  </ModalBase>;
}

export default function OfertasPublicasPage() {
  const { ofertas, compras, loading, error, refetch, comprar } = useOfertasPublicas();
  const role = useAuthStore(state => state.role);
  const [selected, setSelected] = useState(null);
  return <div className="mx-auto max-w-6xl space-y-6 p-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold text-surface-900">Ofertas de café</h1><p className="text-surface-600">Cafés evaluados por laboratorio, publicados por la empresa. Compra sacos completos del empaque indicado.</p></div><Button variant="outline" onClick={() => refetch()}>Actualizar</Button></header>
    {loading && <p role="status">Cargando ofertas…</p>}
    {error && <p role="alert" className="text-danger-700">{error}</p>}
    {!loading && !error && !ofertas.length && <Card>No hay ofertas publicadas por el momento.</Card>}
    <div className="grid gap-4 md:grid-cols-2">{ofertas.map(offer => <Card key={offer.id} className="space-y-3">
      <p className="text-xs font-mono text-surface-500">{offer.codigo_preoferta}</p>
      <h2 className="text-xl font-semibold">{offer.variedad || 'Variedad sin registrar'} · {offer.proceso || 'Proceso sin registrar'}</h2>
      <p className="text-sm text-surface-600">{offer.nombre_finca || 'Finca sin registrar'} · {[offer.municipio, offer.departamento].filter(Boolean).join(', ')}</p>
      <p>SCA: <strong>{offer.resultado_catacion == null ? 'Sin registrar' : Number(offer.resultado_catacion).toFixed(2)}</strong> · USD {offer.precio_kg_usd}/kg</p>
      <p className="text-sm whitespace-pre-line">{offer.conclusiones_catacion || 'Sin conclusiones registradas'}</p>
      <details className="text-sm"><summary className="cursor-pointer font-semibold text-brand-terracota">Resultados físicos del laboratorio</summary>
        <dl className="mt-2 grid grid-cols-2 gap-2">{[['Humedad (%)',offer.humedad_porcentaje],['Densidad (g/L)',offer.densidad_g_l],['Actividad de agua',offer.actividad_agua_aw],['Factor de rendimiento',offer.factor_rendimiento],['Dictamen',offer.analisis_fisico_conforme===true?'Conforme':offer.analisis_fisico_conforme===false?'No conforme':null]].map(([label,value])=><div key={label}><dt className="text-surface-500">{label}</dt><dd>{value??'Sin registrar'}</dd></div>)}</dl>
      </details>
      <p>{offer.trilla_lista ? `${offer.sacos_disponibles} sacos disponibles de ${offer.empaque_kg} kg` : 'En preparación de trilla. La compra se habilitará con el peso final y empaque confirmados.'}</p>
      {role === ROLES.COMPRADOR ? <Button disabled={!offer.disponible_compra} onClick={() => setSelected(offer)}>Comprar sacos</Button>
        : <Link to="/login" className="font-semibold text-brand-terracota underline">Ingresa como comprador para comprar</Link>}
    </Card>)}</div>
    {role === ROLES.COMPRADOR && <Card className="space-y-3"><h2 className="text-xl font-semibold">Mis compras de ofertas</h2>
      {!compras.length && <p>No tienes compras registradas.</p>}
      {compras.map(order => <div key={order.id} className="border-b border-surface-200 py-3 text-sm">
        <p className="font-semibold">{order.codigo_pedido} · {order.codigo_preoferta}</p>
        <p>{order.cantidad_unidades} sacos · {order.total_kilos} kg · USD {order.monto_total_usd}</p>
        <p>Destino: {order.pais_destino}, {order.puerto_destino} · {order.contenedor_id ? 'Contenedor asignado' : 'Pendiente de asignación a contenedor'}</p>
        <p>Estado: {pedidoEstadoLabel(order.estado)}</p>
      </div>)}
    </Card>}
    {selected && <ComprarSacos key={selected.id} oferta={selected} onClose={() => setSelected(null)} onSave={comprar} />}
  </div>;
}
