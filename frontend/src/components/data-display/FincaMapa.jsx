// ============================================
// FincaMapa — Mapa embebido con la ubicación de una finca (compartido)
// ============================================
// Extraído de comprador/DetalleVariedadPage para reutilizarse en la landing.
// ============================================

import { coordenadasFinca, enlacesGoogleMaps } from '@/lib/ubicacionFinca';
import MapaFincaIgac from './MapaFincaIgac';

export default function FincaMapa({ lat, lng, nombre = 'Finca', zoom = 12, className = 'h-52' }) {
  const coords = coordenadasFinca(lat, lng);
  if (!coords) return <p className="text-sm text-surface-500">Esta finca aún no tiene coordenadas válidas registradas. Agrega su latitud y longitud para verla en el mapa y calcular la ruta.</p>;
  const { lat: latitude, lng: longitude } = coords;
  const links = enlacesGoogleMaps(lat, lng);

  return (
    <div className="space-y-3">
    <MapaFincaIgac key={`${latitude}:${longitude}:${zoom}`} lat={latitude} lng={longitude} nombre={nombre} zoom={zoom} className={className} />
    <p className="text-xs text-surface-500">{latitude}, {longitude}</p>
    <div className="flex flex-wrap gap-4 text-sm font-semibold text-brand-terracota">
      <a href={links.mapa} target="_blank" rel="noopener noreferrer">Ver en Google Maps</a>
      <a href={links.ruta} target="_blank" rel="noopener noreferrer">Cómo llegar en Google Maps</a>
    </div>
    </div>
  );
}

