import { useEffect, useRef, useState } from 'react';
import { MapPin, Minus, Plus } from 'lucide-react';
import { IGAC_MAX_ZOOM, IGAC_MIN_ZOOM, IGAC_PORTAL, encuadreMapaIgac, nivelMapaIgac, posicionPuntoIgac, teselasMapaIgac } from '@/lib/mapaIgac';

// Vista visual centrada en la finca. Las rutas continúan en Google Maps.
export default function MapaFincaIgac({ lat, lng, nombre, zoom, className, puntos, onSeleccionar, seleccionadoId }) {
  const container = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoomDelta, setZoomDelta] = useState(0);
  const [ready, setReady] = useState(false);
  const [results, setResults] = useState({});
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    // Evita consultas mientras se escriben las coordenadas en el formulario.
    const timer = setTimeout(() => setReady(true), 450);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const node = container.current;
    if (!node) return undefined;
    const observer = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setSize({ width: Math.min(Math.round(width), 2048), height: Math.min(Math.round(height), 1024) });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const encuadre = puntos ? encuadreMapaIgac(puntos, size.width, size.height) : { lat, lng, zoom: nivelMapaIgac(zoom) };
  const level = nivelMapaIgac(encuadre.zoom + zoomDelta);
  const tiles = ready ? teselasMapaIgac(encuadre.lat, encuadre.lng, level, size.width, size.height) : [];
  const statusKey = tile => `${retry}:${tile.id}`;
  const loaded = tiles.filter(tile => results[statusKey(tile)] === 'loaded').length;
  const failed = tiles.some(tile => results[statusKey(tile)] === 'error');
  const pending = !ready || !tiles.length || tiles.some(tile => !results[statusKey(tile)]);
  const status = (tile, value) => setResults(previous => ({ ...previous, [statusKey(tile)]: value }));

  return <div className="space-y-2">
    <div ref={container} role="group" aria-label={puntos ? nombre : `Mapa de ${nombre}`} className={`relative isolate overflow-hidden rounded-xl border border-surface-200 bg-surface-100 ${className}`}>
      {tiles.map(tile => <img key={`${retry}:${tile.id}`} src={tile.src} alt="" width={256} height={256}
        loading="lazy" decoding="async" draggable={false} referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => status(tile, 'loaded')} onError={() => status(tile, 'error')}
        className="pointer-events-none absolute max-w-none select-none" style={{ left: tile.left, top: tile.top }} />)}
      {pending && !loaded && <p role="status" className="absolute inset-0 flex items-center justify-center bg-surface-100 p-4 text-center text-sm text-surface-600">Cargando mapa de Colombia…</p>}
      {loaded > 0 && !puntos && <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full text-brand-terracota" title={nombre}>
        <MapPin className="h-10 w-10 fill-brand-tint drop-shadow" strokeWidth={2.5} aria-hidden="true" />
        <span className="sr-only">Ubicación registrada de {nombre}</span>
      </div>}
      {puntos?.map(point => {
        const position = posicionPuntoIgac(point, encuadre, level, size.width, size.height);
        if (!position) return null;
        return <button key={point.id} type="button" title={point.nombre} aria-label={`Ver finca ${point.nombre}`} aria-pressed={point.id === seleccionadoId}
          onClick={() => onSeleccionar?.(point.id)} style={position}
          className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md focus:outline-2 focus:outline-offset-2 focus:outline-brand-terracota ${point.id === seleccionadoId ? 'z-10 h-6 w-6 bg-brand-teal' : 'h-4 w-4 bg-brand-terracota hover:h-5 hover:w-5'}`} />;
      })}
      <div className="absolute right-3 top-3 flex flex-col gap-1 rounded-lg bg-white p-1 shadow-md">
        <button type="button" aria-label="Acercar mapa" disabled={level >= IGAC_MAX_ZOOM} onClick={() => setZoomDelta(level + 1 - encuadre.zoom)} className="rounded p-2 text-surface-800 hover:bg-surface-100 disabled:opacity-40"><Plus className="h-4 w-4" /></button>
        <button type="button" aria-label="Alejar mapa" disabled={level <= IGAC_MIN_ZOOM} onClick={() => setZoomDelta(level - 1 - encuadre.zoom)} className="rounded p-2 text-surface-800 hover:bg-surface-100 disabled:opacity-40"><Minus className="h-4 w-4" /></button>
      </div>
      <a href={IGAC_PORTAL} target="_blank" rel="noopener noreferrer" className="absolute bottom-0 right-0 bg-white/95 px-2 py-1 text-[10px] text-surface-700">Mapa Híbrido Colombia · © IGAC</a>
    </div>
    {failed && <p role="status" className="text-xs text-surface-600">El mapa no está disponible en esta zona o no pudo cargar por completo. <button type="button" onClick={() => setRetry(value => value + 1)} className="font-semibold text-brand-terracota underline">Reintentar</button>. También puedes abrir la ubicación en Google Maps.</p>}
  </div>;
}
