import { coordenadasFinca } from './ubicacionFinca.js';

// Mapa Híbrido Colombia, publicado y utilizado por Colombia en Mapas (IGAC).
// Servicio público de teselas: no requiere claves ni una cuenta de facturación.
export const IGAC_SERVICE = 'https://tiles.arcgis.com/tiles/RVvWzU3lgJISqdke/arcgis/rest/services/Mapa_Hibrido/MapServer';
export const IGAC_PORTAL = 'https://www.colombiaenmapas.gov.co/';
export const IGAC_MIN_ZOOM = 3;
export const IGAC_MAX_ZOOM = 15;

export function nivelMapaIgac(value) {
  const zoom = Number(value);
  return Number.isFinite(zoom) ? Math.min(IGAC_MAX_ZOOM, Math.max(IGAC_MIN_ZOOM, Math.round(zoom))) : 12;
}

function proyectar(lat, lng) {
  const latitude = Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI / 180;
  return { x: (lng + 180) / 360, y: (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 };
}

export function encuadreMapaIgac(points, width, height) {
  const valid = points.map(p => coordenadasFinca(p.lat, p.lng)).filter(Boolean);
  if (!valid.length) return { lat: 4.5, lng: -74, zoom: 5 };
  const projected = valid.map(p => proyectar(p.lat, p.lng));
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of projected) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const availableWidth = Math.max(64, (width || 640) - 80);
  const availableHeight = Math.max(64, (height || 400) - 100);
  const scale = Math.min(availableWidth / Math.max((maxX - minX) * 256, 0.000001), availableHeight / Math.max((maxY - minY) * 256, 0.000001));
  return { lng: (minX + maxX) / 2 * 360 - 180,
    lat: Math.atan(Math.sinh(Math.PI * (1 - minY - maxY))) * 180 / Math.PI,
    zoom: nivelMapaIgac(Math.min(13, Math.floor(Math.log2(scale)))) };
}

export function posicionPuntoIgac(point, center, zoom, width, height) {
  if (!coordenadasFinca(point.lat, point.lng) || !coordenadasFinca(center.lat, center.lng)) return null;
  const p = proyectar(point.lat, point.lng), c = proyectar(center.lat, center.lng);
  const world = 256 * 2 ** nivelMapaIgac(zoom);
  const left = width / 2 + (p.x - c.x) * world;
  const top = height / 2 + (p.y - c.y) * world;
  return left >= 0 && left <= width && top >= 0 && top <= height ? { left, top } : null;
}

export function teselasMapaIgac(lat, lng, zoom, width, height) {
  const coords = coordenadasFinca(lat, lng);
  if (!coords || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return [];
  const level = nivelMapaIgac(zoom);
  const count = 2 ** level;
  const latitude = Math.max(-85.05112878, Math.min(85.05112878, coords.lat)) * Math.PI / 180;
  const centerX = (coords.lng + 180) / 360 * count * 256;
  const centerY = (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 * count * 256;
  // Solicita solamente las teselas visibles, con un límite para pantallas grandes.
  const w = Math.min(width, 2048), h = Math.min(height, 1024);
  const left = centerX - w / 2, top = centerY - h / 2;
  const tiles = [];
  for (let y = Math.floor(top / 256); y < Math.ceil((top + h) / 256); y++) {
    if (y < 0 || y >= count) continue;
    for (let x = Math.floor(left / 256); x < Math.ceil((left + w) / 256); x++) {
      const column = ((x % count) + count) % count;
      tiles.push({ id: `${level}/${y}/${column}`, src: `${IGAC_SERVICE}/tile/${level}/${y}/${column}`,
        left: x * 256 - left, top: y * 256 - top });
    }
  }
  return tiles;
}
