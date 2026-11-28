import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, Factory, PackageCheck, Pencil, RefreshCw, Search, Ship } from 'lucide-react';
import { Button } from '@/components/ui';
import useAuthStore from '@/store/useAuthStore';
import { estadosTrilla } from '@/context/empresa/modeloTrilla';
import { useTrillaEmpresa } from '../hooks/useTrillaEmpresa';
import { DetalleTrillaModal, PreparacionTrillaModal, RecepcionTrillaModal, numeroTrilla } from './TrillaLoteModales';
import TrillaRealPanel from './TrillaRealPanel';

const coloresEstado = {
  pendiente: 'bg-surface-100 text-surface-600', en_evaluacion: 'bg-brand-amber/15 text-surface-800',
  aprobado: 'bg-brand-teal/10 text-brand-teal', rechazado: 'bg-danger-50 text-danger-700',
  en_trilla: 'bg-brand-tint text-brand-terracota', consolidado: 'bg-brand-teal/10 text-brand-teal',
};
const enProceso = new Set(['aprobado', 'en_trilla']);

function Estado({ estado }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${coloresEstado[estado]}`}>{estadosTrilla[estado]}</span>;
}

function PanelEmpresa({ empresaId, preparacion, contenedorInicial, prueba }) {
  const { contenedores, laboratorios, cargando, error, reintentar, guardarRecepcion, guardarPreparacion, simularRespuesta } = useTrillaEmpresa(empresaId, prueba);
  const [contenedorId, setContenedorId] = useState(prueba ? null : contenedorInicial ?? null);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [modal, setModal] = useState(null);
  const seleccionado = contenedores.find((item) => String(item.id) === String(contenedorId));
  const seleccionadoLote = seleccionado?.lotes.find((item) => item.clave === modal?.clave);
  const termino = busqueda.trim().toLocaleLowerCase('es');
  const visibles = contenedores.filter((item) => `${item.codigo} ${item.destino}`.toLocaleLowerCase('es').includes(termino));
  const lotes = seleccionado?.lotes.filter((item) => (filtro === 'todos' || filtro === item.estado)
    && `${item.codigo} ${item.caficultor} ${item.laboratorio ?? ''}`.toLocaleLowerCase('es').includes(termino)) ?? [];
  const seleccionar = (id) => { setContenedorId(id); setBusqueda(''); setFiltro('todos'); };
  const cerrar = () => setModal(null);

  return <div className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-terracota">
        <Factory className="h-4 w-4" aria-hidden="true" /> Recepción · Calidad · Consolidación</p>
        <h1 className="text-2xl font-bold text-surface-900">{preparacion ? 'Preparación del contenedor' : 'Trilla'}</h1>
        <p className="mt-1 max-w-2xl text-sm text-surface-600">{preparacion
          ? 'Consulta la malla, la norma y la aprobación del laboratorio antes de preparar cada lote vendido.'
          : 'Recibe el café vendido, selecciona el laboratorio y sigue su preparación hasta la consolidación.'}</p>
      </div>
      {!prueba && <Button variant="outline" size="sm" onClick={reintentar} disabled={cargando}><RefreshCw className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} aria-hidden="true" /> Actualizar informes</Button>}
    </header>
    <p className="rounded-xl border border-brand-amber/25 bg-brand-amber/5 px-4 py-3 text-xs leading-relaxed text-surface-600">
      {prueba ? 'Datos ficticios para explorar la interfaz. Puedes recibir café, simular la respuesta del laboratorio, iniciar trilla y consolidar. Los cambios de prueba se guardan aparte de tus operaciones reales.'
        : 'Borrador local: la recepción, la selección del laboratorio y la preparación se conservan en este navegador; todavía no se envían al laboratorio ni al contenedor. Los resultados del laboratorio se consultan de los informes registrados.'}
    </p>
    {cargando ? <div role="status" className="rounded-2xl border border-surface-200 bg-white p-10 text-center text-sm text-surface-500">Cargando contenedores y lotes vendidos…</div>
      : error ? <div role="alert" className="rounded-2xl border border-danger-200 bg-white p-6"><p className="mb-3 text-sm text-danger-700">{error}</p><Button variant="outline" onClick={reintentar}>Reintentar</Button></div>
        : <>
          {seleccionado && <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => seleccionar(null)}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Contenedores</Button>
            <span className="text-sm font-semibold text-surface-900">{seleccionado.codigo}</span><span className="text-sm text-surface-500">{seleccionado.destino}</span>
          </div>}
          {contenedorId && !seleccionado && <p role="status" className="text-sm text-surface-600">Este contenedor no tiene lotes vendidos disponibles para preparar.</p>}
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-60 flex-1"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-surface-400" aria-hidden="true" />
              <input aria-label={seleccionado ? 'Buscar lote, caficultor o laboratorio' : 'Buscar contenedor o destino'} value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)} placeholder={seleccionado ? 'Buscar lote, caficultor o laboratorio' : 'Buscar contenedor o destino'}
                className="w-full rounded-xl border border-surface-200 bg-white py-2.5 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-terracota/30" /></div>
            {seleccionado && <select aria-label="Filtrar lotes por estado" value={filtro} onChange={(event) => setFiltro(event.target.value)} className="rounded-xl border border-surface-200 bg-white px-3 py-2.5 text-sm">
              <option value="todos">Todos los estados</option>{Object.entries(estadosTrilla).map(([valor, titulo]) => <option key={valor} value={valor}>{titulo}</option>)}
            </select>}
          </div>
          {!seleccionado ? <div className="grid gap-4 xl:grid-cols-2">
            {visibles.map((item) => {
              const preparados = item.lotes.filter((lote) => lote.estado === 'consolidado').length;
              const totalKg = item.lotes.reduce((total, lote) => total + lote.kilosVendidos, 0);
              return <article key={item.id} className="rounded-2xl border border-surface-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3"><div className="rounded-xl bg-brand-tint p-3 text-brand-terracota"><Ship className="h-5 w-5" aria-hidden="true" /></div>
                  <div className="min-w-0 flex-1"><h2 className="break-words font-semibold text-surface-900">{item.codigo}</h2><p className="mt-1 text-sm text-surface-500">{item.destino}</p></div>
                  <span className="rounded-full bg-surface-100 px-2 py-1 text-xs text-surface-600">{item.estado === 'LLENO_CERRADO' ? 'Reservas cerradas' : 'En preparación'}</span></div>
                <dl className="my-5 grid grid-cols-3 gap-3 border-y border-surface-100 py-4">
                  <div><dt className="text-xs text-surface-500">Lotes vendidos</dt><dd className="mt-1 text-lg font-semibold text-surface-900">{item.lotes.length}</dd></div>
                  <div><dt className="text-xs text-surface-500">Café vendido</dt><dd className="mt-1 text-lg font-semibold text-surface-900">{numeroTrilla.format(totalKg)} <span className="text-xs font-normal">kg</span></dd></div>
                  <div><dt className="text-xs text-surface-500">Consolidados</dt><dd className="mt-1 text-lg font-semibold text-brand-teal">{preparados} <span className="text-xs font-normal">/ {item.lotes.length}</span></dd></div>
                </dl>
                <Button className="w-full sm:w-auto" variant="outline" onClick={() => seleccionar(item.id)}>Ver contenedor <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
              </article>;
            })}
            {!visibles.length && <div className="col-span-full rounded-2xl border border-dashed border-surface-300 bg-white p-10 text-center">
              <PackageCheck className="mx-auto mb-3 h-8 w-8 text-surface-400" aria-hidden="true" /><h2 className="font-semibold text-surface-900">{termino ? 'Sin coincidencias' : 'Sin contenedores listos para preparar'}</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-surface-500">Se mostrarán contenedores con reservas cerradas o en preparación que tengan pedidos con anticipo o pago confirmado.</p>
            </div>}
          </div> : <div className="overflow-x-auto rounded-2xl border border-surface-200 bg-white">
            <table className="w-full text-left text-sm"><caption className="sr-only">Lotes vendidos del contenedor {seleccionado.codigo}</caption>
              <thead className="border-b border-surface-200 bg-surface-50 text-xs text-surface-500"><tr>{['Código / Café', 'Caficultor', 'Laboratorio', 'Malla / Norma', 'Estado', 'Acciones'].map((titulo) => <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>)}</tr></thead>
              <tbody className="divide-y divide-surface-100">{lotes.map((lote) => <tr key={lote.clave} className="hover:bg-surface-50/60">
                <td className="px-4 py-4"><p className="font-mono font-semibold text-surface-900">{lote.codigo}</p><p className="mt-1 text-xs text-surface-500">{lote.variedad || 'Sin variedad'} · {numeroTrilla.format(lote.kilosVendidos)} kg vendidos</p></td>
                <td className="px-4 py-4"><p className="font-medium text-surface-800">{lote.caficultor}</p><p className="mt-1 text-xs text-surface-500">{lote.finca || 'Finca sin registrar'}</p></td>
                <td className="px-4 py-4 text-surface-600">{lote.laboratorio || 'Pendiente de seleccionar'}</td>
                <td className="px-4 py-4"><p className="font-medium text-surface-800">{lote.malla ? `Malla ${lote.malla}` : 'Malla por definir'}</p><p className="mt-1 max-w-48 break-words text-xs text-surface-500">{lote.norma || 'Norma por definir'}</p></td>
                <td className="px-4 py-4"><Estado estado={lote.estado} /></td>
                <td className="px-4 py-4"><div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="ghost" aria-label={`Ver lote ${lote.codigo}`} onClick={() => setModal({ tipo: 'detalle', clave: lote.clave })}><Eye className="h-4 w-4" aria-hidden="true" /> Ver</Button>
                  {!['en_trilla', 'consolidado'].includes(lote.estado) && <Button size="sm" variant="outline" onClick={() => setModal({ tipo: 'recepcion', clave: lote.clave })}><Pencil className="h-4 w-4" aria-hidden="true" /> {lote.recepcion ? 'Editar' : 'Recibir café'}</Button>}
                  {lote.estado !== 'consolidado' && <Button size="sm" disabled={!enProceso.has(lote.estado)} title={!enProceso.has(lote.estado) ? 'Requiere aprobación de segunda fase del laboratorio' : undefined}
                    onClick={() => setModal({ tipo: 'preparacion', clave: lote.clave })}>{lote.estado === 'en_trilla' ? 'Continuar trilla' : 'Iniciar trilla'}</Button>}
                </div></td>
              </tr>)}
              {!lotes.length && <tr><td colSpan={6} className="p-8 text-center text-surface-500">No hay lotes que coincidan con los filtros.</td></tr>}</tbody>
            </table>
          </div>}
        </>}
    {seleccionadoLote && modal.tipo === 'detalle' && <DetalleTrillaModal key={seleccionadoLote.clave} lote={seleccionadoLote} onClose={cerrar} onSimular={prueba ? simularRespuesta : undefined} />}
    {seleccionadoLote && modal.tipo === 'recepcion' && <RecepcionTrillaModal key={seleccionadoLote.clave} lote={seleccionadoLote} laboratorios={laboratorios} onClose={cerrar} onGuardar={guardarRecepcion} />}
    {seleccionadoLote && modal.tipo === 'preparacion' && <PreparacionTrillaModal key={seleccionadoLote.clave} lote={seleccionadoLote} onClose={cerrar} onGuardar={guardarPreparacion} />}
  </div>;
}

export default function TrillaPanel({ preparacion = false, contenedorInicial }) {
  const empresaId = useAuthStore((state) => state.user?.empresa_id);
  const [prueba, setPrueba] = useState(false);
  if (!empresaId) return <p role="alert" className="text-sm text-danger-700">Tu cuenta no tiene una empresa vinculada.</p>;
  return <div className="space-y-4">
    <div className="inline-flex gap-1 rounded-xl border border-surface-200 bg-white p-1" role="group" aria-label="Origen de los datos de trilla">
      <button type="button" aria-pressed={prueba} onClick={() => setPrueba(true)} className={`rounded-lg px-4 py-2 text-sm font-medium ${prueba ? 'bg-brand-tint text-brand-terracota' : 'text-surface-500 hover:bg-surface-50'}`}>Datos de prueba</button>
      <button type="button" aria-pressed={!prueba} onClick={() => setPrueba(false)} className={`rounded-lg px-4 py-2 text-sm font-medium ${!prueba ? 'bg-brand-tint text-brand-terracota' : 'text-surface-500 hover:bg-surface-50'}`}>Datos reales</button>
    </div>
    {prueba ? <PanelEmpresa key={`${empresaId}:prueba`} empresaId={empresaId} preparacion={preparacion} contenedorInicial={contenedorInicial} prueba />
      : <TrillaRealPanel empresaId={empresaId} contenedorInicial={contenedorInicial} />}
  </div>;
}
