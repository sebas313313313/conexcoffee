import { useCallback, useState } from 'react';
import { useEmpresa } from '@/hooks/useEmpresa';
import PreparacionQrPreoferta from '@/components/PreparacionQrPreoferta';
import DespacharMuestraBrokerModal from '../components/DespacharMuestraBrokerModal';
export default function EmpresaPrecintosPage() {
  const { preofertas, cargarQrPreoferta, prepararQrPreoferta, imprimirQrPreoferta } = useEmpresa();
  const [muestra, setMuestra] = useState(null);
  const [comercial, setComercial] = useState(null);
  const cargar = async id => { const rows = await cargarQrPreoferta(id); setComercial(rows.find(r => r.muestra_destino === 'COMERCIAL')); return rows; };
  return <div className="space-y-5"><PreparacionEmpresa preofertas={preofertas || []} cargarQrPreoferta={cargarQrPreoferta} preparar={prepararQrPreoferta} imprimirQr={imprimirQrPreoferta} onRows={setComercial} />
    {comercial && <div className="print:hidden">{comercial.despacho_broker ? <p>Muestra comercial despachada a {comercial.despacho_broker.broker_nombre}</p> : <button className="font-semibold text-brand-terracota" onClick={() => setMuestra(comercial)}>Despachar muestra al país del broker</button>}</div>}
    {muestra && <DespacharMuestraBrokerModal precinto={muestra} onClose={() => setMuestra(null)} onSaved={async () => { await cargar(muestra.preoferta_id); setMuestra(null); }} />}
  </div>;
}
function PreparacionEmpresa({ preofertas, cargarQrPreoferta, preparar, imprimirQr, onRows }) {
  const cargar = useCallback(async id => { const rows = await cargarQrPreoferta(id); onRows(rows.find(r => r.muestra_destino === 'COMERCIAL') || null); return rows; }, [cargarQrPreoferta, onRows]);
  return <PreparacionQrPreoferta preofertas={preofertas} cargar={cargar} preparar={preparar} imprimirQr={imprimirQr} />;
}
