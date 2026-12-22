const vacio = value => value == null || (typeof value === 'string' && !value.trim());
const decimal = value => (typeof value === 'number' || typeof value === 'string') && !vacio(value) && Number.isFinite(Number(value));

export function coordenadasFinca(lat, lng) {
  if (!decimal(lat) || !decimal(lng)) return null;
  const latitude = Number(lat), longitude = Number(lng);
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { lat: latitude, lng: longitude };
}

export function coordenadasPayload(latitud, longitud) {
  if (vacio(latitud) && vacio(longitud)) return { latitud: null, longitud: null };
  const coords = coordenadasFinca(latitud, longitud);
  if (!coords) throw new Error('Ingresa latitud y longitud válidas: latitud entre −90 y 90, y longitud entre −180 y 180. Usa punto para los decimales.');
  return { latitud: coords.lat, longitud: coords.lng };
}

export function enlacesGoogleMaps(lat, lng) {
  const coords = coordenadasFinca(lat, lng);
  if (!coords) return null;
  const point = `${coords.lat},${coords.lng}`;
  return {
    mapa: `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: point })}`,
    ruta: `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: point, dir_action: 'navigate' })}`,
  };
}
