import { useId, useRef, useState } from 'react';
import { ImagePlus, Upload, X } from 'lucide-react';
import { imageFileDataUrl } from '@/lib/imageFile';

export default function BlogImagenField({ value, onChange, disabled, onReadingChange }) {
  const inputId = useId();
  const input = useRef(null);
  const reading = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  const selectFiles = async files => {
    if (disabled || reading.current || !files?.length) return;
    setError('');
    if (files.length !== 1) { setError('Selecciona una sola imagen destacada.'); return; }
    reading.current = true;
    onReadingChange(true);
    try { onChange(await imageFileDataUrl(files[0])); }
    catch (failure) { setError(failure.message || 'No se pudo leer la imagen.'); }
    finally { reading.current = false; onReadingChange(false); }
  };

  return <div className="space-y-2">
    <p className="text-sm font-semibold text-surface-700">Imagen destacada *</p>
    <label htmlFor={inputId}
      onDragOver={event => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => { event.preventDefault(); setDragging(false); void selectFiles(event.dataTransfer.files); }}
      className={`flex min-h-40 flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border-2 border-dashed p-4 text-center focus-within:ring-2 focus-within:ring-brand-terracota ${disabled ? 'cursor-wait opacity-60' : 'cursor-pointer'} ${dragging ? 'border-brand-terracota bg-brand-tint' : 'border-surface-300 bg-surface-50'}`}>
      <input id={inputId} ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif"
        disabled={disabled} aria-label="Seleccionar imagen destacada" aria-describedby={`${inputId}-help`}
        className="sr-only" onChange={event => { void selectFiles(event.target.files); event.target.value = ''; }} />
      {value ? <img src={value} alt="Vista previa de la imagen destacada" className="max-h-52 w-full rounded-lg object-contain" /> : <ImagePlus className="h-9 w-9 text-brand-terracota" />}
      <span className="inline-flex items-center gap-2 text-sm font-semibold text-brand-terracota"><Upload className="h-4 w-4" />{value ? 'Arrastra otra imagen o selecciona para cambiarla' : 'Arrastra tu imagen aquí o selecciona un archivo'}</span>
    </label>
    <p id={`${inputId}-help`} className="text-xs text-surface-500">JPG, PNG, WebP o AVIF · máximo 5 MB.</p>
    {value && <button type="button" disabled={disabled} onClick={() => { onChange(''); setError(''); input.current?.focus(); }}
      className="inline-flex items-center gap-1 text-xs font-semibold text-danger-700 disabled:opacity-50"><X className="h-3.5 w-3.5" />Quitar imagen</button>}
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
  </div>;
}
