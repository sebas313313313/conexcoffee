import { useEffect, useState } from 'react';
import { cargarTrmVigente } from '@/context/empresa/trm';
import { Input } from '@/components/ui';
import { calcularEmpaque, empaquesOferta } from '../lib/configuracionOferta';
import { resumirGranulometria } from '@/context/muestras/detalle';

const usd = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'USD', currencyDisplay: 'code' });
const cop = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export default function ConfiguracionPublicacionFields({ oferta, value, onChange, disabled }) {
  const precio = value.precioCop ?? '';
  const trm = value.trm ?? null;
  const [intento, setIntento] = useState(0);
  const empaque = oferta.empaque_trilla || value.empaqueKg || '';
  const instrucciones = value.instrucciones ?? '';

  const cantidadKg = Number(oferta.cantidad_kg_configurada) || 0;
  const pesoReal = oferta.origen_peso_configuracion === 'TRILLA';
  const kilos = value => Number(value).toLocaleString('es-CO', { maximumFractionDigits: 2 });
  const mallaOferta = oferta.malla_trilla ?? resumirGranulometria(oferta.analisis_fisico || {})?.malla ?? null;
  const precioKiloCop = Number(precio) > 0 ? Number(precio) : null;
  const tasaDolar = trm?.tasa ? Number(trm.tasa) : null;

  const { sacos, restante } = calcularEmpaque(cantidadKg, Number(empaque));
  const precioUsd = precioKiloCop != null && tasaDolar ? Math.round(precioKiloCop / tasaDolar * 100) / 100 : null;
  const totalLoteCop = precioKiloCop != null && cantidadKg > 0 ? precioKiloCop * cantidadKg : null;
  const totalLoteUsd = precioUsd != null ? precioUsd * cantidadKg : null;

  useEffect(() => {
    const controller = new AbortController();
    cargarTrmVigente(controller.signal)
      .then((vigente) => { if (!controller.signal.aborted) onChange(previous => ({ ...previous, trm: vigente })); })
      .catch(() => { if (!controller.signal.aborted) onChange(previous => ({ ...previous, trm: { error: true } })); });
    return () => controller.abort();
  }, [intento, onChange]);

  return (
      <fieldset disabled={disabled} className="space-y-4 rounded-xl border border-surface-200 p-4">
        <legend className="px-2 font-semibold">Configuración de venta de la oferta</legend>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-surface-600">{oferta.variedad} · {cantidadKg > 0 ? `${kilos(cantidadKg)} kg de excelso ${pesoReal ? 'confirmados en trilla' : 'estimados'}` : 'Peso aprovechable pendiente'}</p>
            <span
              role="status"
              aria-label={mallaOferta ? `Ofertado sobre malla ${mallaOferta}` : 'Malla por confirmar'}
              className="inline-flex items-center rounded-full border border-brand-terracota/30 bg-brand-tint px-2.5 py-0.5 text-xs font-semibold text-brand-terracota"
            >
              {mallaOferta ? `Ofertado sobre malla ${mallaOferta}` : 'Malla por confirmar'}
            </span>
          </div>
          <div className="rounded-lg border border-surface-200 bg-surface-50 px-3 py-1.5 text-xs text-surface-700">
            <span role="status">
              {trm?.tasa ? <>TRM vigente <strong className="tabular-nums">1 USD = {cop.format(trm.tasa)} COP</strong></>
                : trm?.error ? 'TRM vigente no disponible' : 'Consultando TRM…'}
            </span>
            {trm?.error && <button type="button" className="ml-2 font-semibold text-brand-terracota underline"
              onClick={() => { onChange(previous => ({ ...previous, trm: null })); setIntento((valor) => valor + 1); }}>Reintentar</button>}
            {trm?.fecha && <span className="ml-2">Fecha: {trm.fecha}</span>}
          </div>
        </div>
        {cantidadKg > 0 ? <p className="rounded-lg bg-surface-50 p-3 text-sm text-surface-600">
          {pesoReal ? 'Se utiliza el peso real de excelso registrado en la trilla consolidada.'
            : <>Pergamino: {kilos(oferta.peso_pergamino_kg)} kg · Factor del laboratorio: {kilos(oferta.factor_rendimiento)} kg de pergamino por 70 kg de excelso.<br />
              Excelso estimado: {kilos(oferta.peso_pergamino_kg)} × 70 ÷ {kilos(oferta.factor_rendimiento)} = <strong>{kilos(cantidadKg)} kg</strong>. La trilla confirmará el peso y la cantidad final de sacos.</>}
        </p> : <p role="alert" className="rounded-lg bg-surface-50 p-3 text-sm text-danger-700">No se puede estimar el empaque: el laboratorio debe registrar un factor de rendimiento válido o debe existir una trilla consolidada con peso real.</p>}
        <div className="grid items-end gap-3 sm:grid-cols-2">
          <Input label="Precio por kilo (COP)" type="number" min="0.01" step="0.01" required value={precio}
            onChange={(event) => onChange(previous => ({ ...previous, precioCop: event.target.value }))} />
          <div className="rounded-lg bg-brand-tint px-3 py-2">
            <p className="text-xs text-surface-600">Precio estimado en USD/kg</p>
            <output aria-label="Precio estimado en USD por kilo" className="font-bold text-brand-terracota">
              {precioUsd == null ? '—' : usd.format(precioUsd)}
            </output>
          </div>
        </div>
        <div className="space-y-3 rounded-xl border border-surface-200 bg-surface-50 p-3.5" aria-label="Resumen de valor total del lote">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-200 pb-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-surface-700">
              Valor de referencia del lote (calculado)
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-surface-600">
              <span className="rounded-md bg-white px-2 py-0.5 font-medium text-surface-700 border border-surface-200 tabular-nums">
                Café: {cantidadKg.toLocaleString('es-CO')} kg
              </span>
              <span className="rounded-md bg-white px-2 py-0.5 font-medium text-surface-700 border border-surface-200 tabular-nums">
                Dólar: {tasaDolar ? `${cop.format(tasaDolar)} COP` : '—'}
              </span>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="select-none rounded-lg border border-surface-200 bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-surface-600">Total del lote en Pesos (COP)</p>
                <span className="rounded bg-surface-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-surface-500">
                  {pesoReal ? 'Confirmado' : 'Estimado'}
                </span>
              </div>
              <output
                aria-label="Total del lote en pesos colombianos"
                className="mt-1 block text-base font-bold text-surface-900 tabular-nums"
              >
                {totalLoteCop == null ? '—' : `$ ${cop.format(totalLoteCop)} COP`}
              </output>
              <p className="mt-0.5 text-[11px] text-surface-500 tabular-nums">
                {precioKiloCop != null
                  ? `${cantidadKg.toLocaleString('es-CO')} kg × $ ${cop.format(precioKiloCop)} COP/kg`
                  : 'Se calcula al ingresar el precio por kilo'}
              </p>
            </div>
            <div className="select-none rounded-lg border border-brand-terracota/25 bg-brand-tint px-3.5 py-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-surface-700">Total del lote en Dólares (USD)</p>
                <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-terracota">
                  {pesoReal ? 'Confirmado' : 'Estimado'}
                </span>
              </div>
              <output
                aria-label="Total del lote en dólares"
                className="mt-1 block text-base font-bold text-brand-terracota tabular-nums"
              >
                {totalLoteUsd == null ? '—' : usd.format(totalLoteUsd)}
              </output>
              <p className="mt-0.5 text-[11px] text-surface-600 tabular-nums">
                {totalLoteCop != null && tasaDolar
                  ? `Conversión a TRM (${cop.format(tasaDolar)} COP/USD)`
                  : 'Requiere precio por kilo y TRM vigente'}
              </p>
            </div>
          </div>
          <p id="precio-proyectado-ayuda" className="text-xs text-surface-600">
            Valores de referencia calculados con el precio por kilo y el {pesoReal ? 'peso real de excelso' : 'peso estimado de excelso según el factor del laboratorio'}. La venta se realiza por sacos completos del peso final confirmado en trilla; el sobrante no constituye un saco vendible. El precio en USD/kg se fija al publicar y no cambia con la TRM posterior.
          </p>
        </div>
        <label className="block text-sm font-medium text-surface-700">Empaque
          <select required value={empaque} disabled={Boolean(oferta.empaque_trilla)} onChange={(event) => onChange(previous => ({ ...previous, empaqueKg: event.target.value }))}
            className="mt-1 block w-full rounded-lg border border-surface-300 bg-white px-3 py-2">
            <option value="">Selecciona el tamaño del saco</option>
            {empaquesOferta.map((kg) => <option key={kg} value={kg}>Saco de {kg} kg</option>)}
          </select>
        </label>
        {empaque && cantidadKg > 0 && (
          <p role="status" className="rounded-lg bg-surface-50 p-3 text-sm text-surface-700">
            <strong>{pesoReal ? 'Empaque confirmado: ' : 'Empaque estimado: '}{sacos} {sacos === 1 ? 'saco completo' : 'sacos completos'}</strong>
            {restante > 0 && ` · ${kilos(restante)} kg de sobrante ${pesoReal ? 'real' : 'estimado'}`}
          </p>
        )}
        <label className="block text-sm font-medium text-surface-700">Instrucciones de empaque o rotulado (opcional)
          <textarea value={instrucciones} maxLength={300} onChange={(event) => onChange(previous => ({ ...previous, instrucciones: event.target.value }))}
            className="mt-1 block w-full rounded-lg border border-surface-300 px-3 py-2" rows={2} />
        </label>
      </fieldset>
  );
}
