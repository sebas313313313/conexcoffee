import { useState } from 'react';
import { useTecnico } from '@/hooks/useTecnico';
import PreparacionQrPreoferta from '@/components/PreparacionQrPreoferta';
import { InspeccionTecnicaWizard } from '../components';
export default function TecnicoPrecintosPage() {
  const { preofertas, cargarQrPreoferta, prepararQrPreoferta, imprimirQrPreoferta, corregirVinculo } = useTecnico();
  const [wizard, setWizard] = useState(false);
  return <div className="space-y-5"><PreparacionQrPreoferta preofertas={preofertas || []} cargar={cargarQrPreoferta} preparar={prepararQrPreoferta} imprimirQr={imprimirQrPreoferta} corregir={corregirVinculo} />
    <button className="print:hidden rounded-lg bg-brand-terracota px-4 py-2 text-white" onClick={() => setWizard(true)}>Nueva inspección en finca</button>
    <InspeccionTecnicaWizard isOpen={wizard} onClose={() => setWizard(false)} preofertas={preofertas || []} />
  </div>;
}
