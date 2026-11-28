import { useState } from 'react';
import { Button,Card } from '@/components/ui';
import { useTrillaEmpresa } from '../hooks/useTrillaEmpresa';
import { estadosTrilla } from '@/context/empresa/modeloTrilla';
import { RecepcionTrillaModal,PreparacionTrillaModal,DetalleTrillaModal,numeroTrilla } from './TrillaLoteModales';

export default function TrillaRealPanel({empresaId,contenedorInicial}) {
  const {lotes,laboratorios,cargando,error,reintentar,guardarRecepcion,guardarPreparacion}=useTrillaEmpresa(empresaId,false);
  const [busqueda,setBusqueda]=useState('');
  const [modal,setModal]=useState(null);
  const seleccionado=lotes.find(l=>l.clave===modal?.clave);
  const visibles=lotes.filter(l=>(!contenedorInicial||l.contenedor_id===contenedorInicial)
    && `${l.codigo} ${l.caficultor}`.toLocaleLowerCase('es').includes(busqueda.toLocaleLowerCase('es')));
  return <div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3"><div>
      <h1 className="text-2xl font-bold text-surface-900">Trilla y preparación del café aprobado para oferta</h1>
      <p className="mt-1 text-sm text-surface-600">Recepción → segunda evaluación → trilla → excelso listo para asignar a un contenedor.</p>
    </div><Button variant="outline" onClick={reintentar} disabled={cargando}>Actualizar</Button></header>
    <p className="rounded-xl bg-brand-tint p-3 text-sm text-surface-700">La recepción, los informes y la trilla se guardan en el backend. La capacidad del contenedor utilizará únicamente los kilos finales de excelso.</p>
    <input type="search" aria-label="Buscar oferta aprobada" placeholder="Buscar código o caficultor" value={busqueda} onChange={e=>setBusqueda(e.target.value)} className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm" />
    {cargando ? <p role="status">Cargando preparación…</p> : error ? <p role="alert" className="text-danger-700">{error}</p> : <Card className="overflow-x-auto">
      <table className="w-full text-left text-sm"><thead className="bg-surface-50 text-xs text-surface-600"><tr>
        {['Oferta aprobada','Recepción','Laboratorio','Estado','Excelso final','Acciones'].map(h=><th key={h} className="p-3">{h}</th>)}
      </tr></thead><tbody>{visibles.map(l=><tr key={l.clave} className="border-t border-surface-200">
        <td className="p-3"><strong>{l.codigo}</strong><p className="text-xs text-surface-500">{l.caficultor} · {l.variedad}</p></td>
        <td className="p-3">{l.recepcion ? `${numeroTrilla.format(l.recepcion.pesoRecibido)} kg` : 'Pendiente'}</td>
        <td className="p-3">{l.laboratorio||'Por asignar'}</td><td className="p-3">{estadosTrilla[l.estado]}</td>
        <td className="p-3">{l.excelso_kg ? `${numeroTrilla.format(l.excelso_kg)} kg` : 'Pendiente'}{l.codigo_contenedor&&<p className="text-xs text-brand-terracota">{l.codigo_contenedor}</p>}</td>
        <td className="p-3"><div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={()=>setModal({tipo:'detalle',clave:l.clave})}>Ver</Button>
          {!l.contenedor_id&&!['en_trilla','consolidado'].includes(l.estado)&&<Button size="sm" variant="outline" onClick={()=>setModal({tipo:'recepcion',clave:l.clave})}>{l.recepcion?'Editar recepción':'Recibir café'}</Button>}
          {!l.contenedor_id&&['aprobado','en_trilla'].includes(l.estado)&&<Button size="sm" onClick={()=>setModal({tipo:'preparacion',clave:l.clave})}>{l.estado==='en_trilla'?'Continuar trilla':'Iniciar trilla'}</Button>}
          {l.estado==='consolidado'&&!l.contenedor_id&&<span className="text-xs font-semibold text-brand-teal">Disponible para asignar</span>}
        </div></td>
      </tr>)}{!visibles.length&&<tr><td colSpan={6} className="p-8 text-center text-surface-500">No hay ofertas aprobadas para esta preparación.</td></tr>}</tbody></table>
    </Card>}
    {seleccionado&&modal.tipo==='recepcion'&&<RecepcionTrillaModal key={seleccionado.clave} lote={seleccionado} laboratorios={laboratorios} onClose={()=>setModal(null)} onGuardar={guardarRecepcion} />}
    {seleccionado&&modal.tipo==='preparacion'&&<PreparacionTrillaModal key={seleccionado.clave} lote={seleccionado} onClose={()=>setModal(null)} onGuardar={guardarPreparacion} />}
    {seleccionado&&modal.tipo==='detalle'&&<DetalleTrillaModal key={seleccionado.clave} lote={seleccionado} onClose={()=>setModal(null)} />}
  </div>;
}
