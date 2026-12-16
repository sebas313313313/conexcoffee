import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { API_BASE_URL } from '@/lib/env';

function photoUrl(path) {
  if (typeof path !== 'string') return null;
  if (path.startsWith('/api/imagenes/')) {
    const origin = new URL(API_BASE_URL, window.location.origin).origin;
    return new URL(path, origin).href;
  }
  return /^(https?:\/\/|\/(?!\/))/i.test(path) ? path : null;
}

function Foto({ url, label }) {
  const [failed, setFailed] = useState(false);

  return (
    <figure className="min-w-0 overflow-hidden rounded-xl border border-surface-200 bg-white">
      {failed ? (
        <div className="grid aspect-4/3 place-content-center justify-items-center gap-2 bg-surface-50 p-2 text-center text-xs text-surface-600">
          <ImageOff className="size-5" aria-hidden="true" /> No se pudo cargar la foto
        </div>
      ) : (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Ampliar foto: ${label}`} className="block focus-visible:outline-brand-terracota">
          <img src={url} alt={label} loading="lazy" onError={() => setFailed(true)} className="aspect-4/3 w-full bg-surface-50 object-cover" />
        </a>
      )}
      <figcaption className="px-3 py-2 text-xs font-medium text-surface-700">{label}</figcaption>
    </figure>
  );
}

export default function GaleriaPreoferta({ title, description, photos }) {
  const images = photos.map(({ path, label }) => ({ url: photoUrl(path), label })).filter(({ url }) => url);
  return (
    <section className="space-y-2" aria-label={title}>
      <h3 className="text-sm font-semibold text-surface-900">{title}</h3>
      {description && <p className="text-xs text-surface-600">{description}</p>}
      {images.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map(({ url, label }, index) => <Foto key={`${url}-${index}`} url={url} label={label} />)}
        </div>
      ) : <p className="text-sm text-surface-600">Sin fotos registradas.</p>}
    </section>
  );
}
