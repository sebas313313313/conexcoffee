import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { getErrorMessage } from '@/lib/httpErrors';

export default function PreparacionQrPreoferta({ preofertas, cargar, preparar, imprimirQr, corregir }) {
  const [id, setId] = useState('');
  const [pesos, setPesos] = useState(['70.00']);
  const [registros, setRegistros] = useState([]);
  const [hoja, setHoja] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const printRef = useRef(null);
  useEffect(() => {
    let active = true;
    if (id) cargar(id).then(rows => {
      if (!active) return;
      setRegistros(rows);
      const sacos = rows.filter(r => r.tipo_precinto === 'SACO').sort((a,b) => a.numero_saco_consecutivo-b.numero_saco_consecutivo);
      if (sacos.length) setPesos(sacos.map(s => String(s.peso_neto_kg)));
    }).catch(e => { if (active) setError(getErrorMessage(e)); });
    return () => { active = false; };
  }, [id, cargar]);
  const ejecutar = async fn => {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(getErrorMessage(e)); } finally { setBusy(false); }
  };
  const guardar = event => {
    event.preventDefault();
    ejecutar(async () => {
      await preparar({ preoferta_id: id, pesos_sacos_kg: pesos.map(Number) });
      setRegistros(await cargar(id)); setHoja(null);
    });
  };
  const imprimir = () => ejecutar(async () => {
    const codigos = await imprimirQr(registros);
    flushSync(() => setHoja(codigos));
    await Promise.all(Array.from(printRef.current.querySelectorAll('img'), img => img.decode()));
    window.print();
  });
  return <div className="space-y-5">
    <div className="print:hidden space-y-4">
      <h1 className="text-2xl font-bold">QR por preoferta</h1>
      <p className="text-sm text-surface-600">Acuerda con el productor la cantidad y el peso de los sacos antes de la visita. Genera e imprime en la empresa o con tu impresora dos QR de muestras y un QR por saco, todos vinculados a la preoferta. La muestra comercial viajará al país del broker cuando se apruebe el flujo.</p>
      {error && <p role="alert" className="text-danger-700">{error}</p>}
      <form onSubmit={guardar} className="space-y-4 rounded-xl border border-surface-200 bg-white p-4">
        <label className="block">Preoferta
          <select required disabled={busy} value={id} onChange={e => { setId(e.target.value); setRegistros([]); setHoja(null); setPesos(['70.00']); setError(''); }} className="block w-full rounded-lg border border-surface-200 p-2">
            <option value="">Selecciona una preoferta</option>
            {preofertas.map(p => <option key={p.id} value={p.id}>{p.codigo_preoferta || p.codigo || p.id}</option>)}
          </select>
        </label>
        <label className="block">Cantidad de sacos
          <input required disabled={busy} type="number" min="1" max="500" value={pesos.length} onChange={e => {
            const n = Number(e.target.value);
            if (Number.isInteger(n) && n >= 1 && n <= 500) setPesos(prev => Array.from({ length: n }, (_,i) => prev[i] ?? '70.00'));
          }} className="block rounded-lg border border-surface-200 p-2" />
        </label>
        <div className="grid max-h-80 grid-cols-2 gap-3 overflow-auto sm:grid-cols-4">{pesos.map((peso,i) => <label key={i}>Saco {i+1} (kg)
          <input required disabled={busy} type="number" min="0.01" max="999.99" step="0.01" value={peso} onChange={e => setPesos(prev => prev.map((v,j) => i === j ? e.target.value : v))} className="block w-full rounded-lg border border-surface-200 p-2" />
        </label>)}</div>
        <p className="text-sm">Incluye una muestra de laboratorio y una muestra comercial para el broker.</p>
        <button disabled={busy || !id} className="rounded-lg bg-brand-terracota px-4 py-2 text-white disabled:opacity-50">{busy ? 'Procesando…' : 'Guardar preparación y generar QR'}</button>
      </form>
      <button onClick={imprimir} disabled={busy || !registros.length} className="rounded-lg border border-surface-200 px-4 py-2 disabled:opacity-50">Imprimir / reimprimir todos los QR de esta preoferta</button>
      <div className="space-y-2">{registros.map(r => <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-surface-200 p-3 text-sm">
        <span>{r.tipo_precinto === 'MUESTRA' ? `Muestra · ${r.muestra_destino === 'LABORATORIO' ? 'Laboratorio' : 'Comercial / país del broker'}` : `Saco ${r.numero_saco_consecutivo} · ${r.peso_neto_kg} kg`}</span>
        <span className="text-surface-500">{r.codigo_suncho_precinto}</span>
        {corregir && r.tipo_precinto === 'SACO' && <button disabled={busy} onClick={() => ejecutar(async () => {
          const sacos = registros.filter(q => q.tipo_precinto === 'SACO').sort((a,b) => a.numero_saco_consecutivo-b.numero_saco_consecutivo);
          const peso = pesos[sacos.findIndex(q => q.id === r.id)];
          await corregir(r.token_qr_externo, { preoferta_id: id, peso_neto_kg: Number(peso) });
          setRegistros(await cargar(id)); setHoja(null);
        })} className="font-semibold text-brand-terracota">Guardar peso del saco</button>}
      </div>)}</div>
    </div>
    {hoja && <div ref={printRef} className="hidden print:block">
      <h1 className="mb-4 font-bold">{preofertas.find(p => p.id === id)?.codigo_preoferta || id}</h1>
      <div className="grid grid-cols-3 gap-3">{hoja.map(q => <div key={q.id} className="break-inside-avoid border border-surface-300 p-3 text-center">
        <img src={q.dataUrl} alt="QR de trazabilidad" className="mx-auto h-32 w-32" /><p className="break-words text-xs">{q.label}</p>
      </div>)}</div>
    </div>}
  </div>;
}
