import { useState } from 'react';
import { imageFileDataUrl } from '@/lib/imageFile';

export default function FincaGaleriaFields({ value, onChange, onBusy, disabled }) {
  const [error,setError]=useState('');
  const [reading,setReading]=useState(false);
  const images=value.imagenes || [];
  const cover=value.foto_portada_url;
  async function add(event) {
    const input=event.target;
    const files=Array.from(input.files || []);
    if (!files.length || reading) return;
    setError('');
    if(images.length+files.length>8){setError('Puedes guardar hasta 8 imágenes por finca.');input.value='';return;}
    setReading(true);onBusy?.(true);
    try {
      if(files.reduce((sum,file)=>sum+file.size,0)>20*1024*1024)throw new Error('Selecciona como máximo 20 MB de imágenes por guardado.');
      const added=await Promise.all(files.map(imageFileDataUrl));
      const next=[...images,...added];
      if(new Set(next).size!==next.length)throw new Error('Selecciona imágenes diferentes.');
      const pendingBytes=next.filter(url=>url.startsWith('data:')).reduce((sum,url)=>sum+(url.length-url.indexOf(',')-1)*3/4,0);
      if(pendingBytes>20*1024*1024)throw new Error('Las imágenes nuevas no pueden superar 20 MB en total por guardado.');
      onChange({imagenes:next,foto_portada_url:cover || next[0]});
    } catch(failure){setError(failure.message);}
    finally{setReading(false);onBusy?.(false);input.value='';}
  }
  function remove(url) {
    const next=images.filter(image=>image!==url);
    onChange({imagenes:next,foto_portada_url:cover===url?next[0] || null:cover});
  }
  return <section className="space-y-3 rounded-xl border border-surface-200 p-4">
    <h3 className="font-semibold text-surface-900">Imágenes de la finca · {images.length}/8</h3>
    <p className="text-xs text-surface-500">Agrega fotos y elige una como portada. JPG, PNG, WebP o AVIF, máximo 5 MB por imagen y 20 MB de imágenes nuevas por guardado. Se comprimen al guardar.</p>
    {images.length>0 ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{images.map((url,index)=><article key={url} className={`min-w-0 rounded-lg border p-2 ${url===cover?'border-brand-terracota bg-brand-tint':'border-surface-200'}`}>
      <img src={url} alt={`Imagen ${index+1} de la finca${url===cover?', portada':''}`} className="h-28 w-full rounded-md bg-surface-50 object-cover" />
      <button type="button" disabled={disabled || reading} aria-pressed={url===cover} onClick={()=>onChange({imagenes:images,foto_portada_url:url})} className="mt-2 w-full rounded-md border border-surface-200 px-1 py-1.5 text-xs font-semibold text-brand-terracota disabled:opacity-50">{url===cover?'Portada':'Usar como portada'}</button>
      <button type="button" disabled={disabled || reading} onClick={()=>remove(url)} aria-label={`Quitar imagen ${index+1}`} className="mt-1 w-full py-1 text-xs text-danger-700 underline disabled:opacity-50">Quitar</button>
    </article>)}</div> : <p className="text-sm text-surface-500">Sin imágenes registradas.</p>}
    <label className="block text-sm font-medium text-surface-700">Agregar imágenes
      <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled={disabled || reading || images.length>=8} onChange={add} className="mt-2 block w-full text-xs text-surface-600" />
    </label>
    {reading && <p role="status" className="text-xs text-surface-500">Preparando imágenes…</p>}
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
    {images.length>0 && <p className="text-xs text-surface-500">Si quitas la portada, la primera imagen restante será la nueva portada. Los cambios se aplican al guardar la finca.</p>}
  </section>;
}
