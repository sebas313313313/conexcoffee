import { useState } from 'react';
import { Coffee, Expand } from 'lucide-react';
import { ModalBase } from '@/components/modals';
import { galeriaTrazabilidad } from '../lib/galeria';

export default function ImagenesTrazabilidad({ficha}) {
  const [fallidas,setFallidas]=useState([]),[ampliada,setAmpliada]=useState(null);
  const imagenes=galeriaTrazabilidad(ficha).filter(imagen=>!fallidas.includes(imagen.url));
  const [principal,...galeria]=imagenes;
  const muestra=ficha.tipo_precinto==='MUESTRA';
  const identificacion=muestra?`Muestra ${ficha.muestra_destino==='LABORATORIO'?'de laboratorio':'comercial'}`:`Saco ${ficha.numero_saco_consecutivo}`;
  const fallo=url=>setFallidas(actual=>actual.includes(url)?actual:[...actual,url]);
  return <>
    <header className="overflow-hidden rounded-3xl border border-surface-200 bg-white shadow-sm">
      {principal && <figure className="relative isolate bg-surface-100">
        <img src={principal.url} alt={principal.label} fetchPriority="high" decoding="async"
          onError={()=>fallo(principal.url)} className="h-72 w-full object-cover sm:h-96 lg:h-[30rem]" />
        <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/80 via-black/10 to-transparent" />
        <figcaption className="absolute bottom-0 left-0 right-0 space-y-2 p-5 text-white sm:p-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-black/30 px-3 py-1 text-xs font-semibold backdrop-blur-sm"><Coffee className="h-4 w-4" />El origen de tu café</span>
          <h1 className="text-3xl font-bold sm:text-4xl">{ficha.nombre_finca||'Café con origen verificable'}</h1>
          <p className="text-sm text-white/90 sm:text-base">{[ficha.variedad,ficha.municipio,ficha.departamento].filter(Boolean).join(' · ')}</p>
        </figcaption>
        <button type="button" onClick={()=>setAmpliada(principal)} aria-label="Ampliar imagen principal" className="absolute top-4 right-4 rounded-full bg-black/50 p-3 text-white transition hover:bg-black/70"><Expand className="h-5 w-5" /></button>
      </figure>}
      <div className="space-y-2 p-5 sm:p-6">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-brand-terracota"><Coffee className="h-4 w-4" />Trazabilidad ConexCoffee</p>
        {!principal && <h1 className="text-3xl font-bold text-surface-900">{ficha.nombre_finca||'Café con origen verificable'}</h1>}
        <p className="text-sm font-semibold text-surface-800">{identificacion} · {ficha.peso_neto_kg} kg · {ficha.codigo_preoferta}</p>
        <p className="break-all font-mono text-xs text-surface-500">Precinto {ficha.serial}</p>
        {!principal && <p className="text-sm text-surface-500">Este café aún no tiene imágenes disponibles.</p>}
      </div>
    </header>
    {galeria.length>0 && <section className="space-y-3" aria-label="Galería del origen y el café">
      <div><h2 className="text-xl font-bold text-surface-900">Conoce este café en imágenes</h2><p className="mt-1 text-sm text-surface-600">La finca, el almacenamiento y las evidencias registradas para esta oferta.</p></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{galeria.map(imagen=><button key={imagen.url} type="button" onClick={()=>setAmpliada(imagen)}
        aria-label={`Ampliar: ${imagen.label}`} className="group overflow-hidden rounded-2xl border border-surface-200 bg-white text-left transition hover:border-brand-terracota focus-visible:outline-2 focus-visible:outline-brand-terracota">
        <div className="overflow-hidden"><img src={imagen.url} alt={imagen.label} loading="lazy" decoding="async" onError={()=>fallo(imagen.url)} className="aspect-4/3 w-full object-cover transition duration-300 group-hover:scale-105" /></div>
        <span className="block px-3 py-2 text-xs font-semibold text-surface-700">{imagen.label}</span>
      </button>)}</div>
    </section>}
    <ModalBase isOpen={Boolean(ampliada)} onClose={()=>setAmpliada(null)} title={ampliada?.label||'Imagen del café'} size="full">
      {ampliada && <img src={ampliada.url} alt={ampliada.label} className="max-h-[75vh] w-full rounded-xl bg-surface-50 object-contain" />}
    </ModalBase>
  </>;
}
