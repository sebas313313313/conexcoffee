import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  MapPin,
  Store,
  Layers,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui';
import { useEmpresa } from '@/hooks/useEmpresa';
import { getErrorMessage } from '@/lib/httpErrors.js';
import DetalleOfertaLibreModal from '../components/DetalleOfertaLibreModal';
import OfertasProductoresExternos from '../components/OfertasProductoresExternos';

const number = new Intl.NumberFormat('es-CO');
const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });
const dateFmt = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' });
const processes = {
  LAVADO: 'Lavado',
  NATURAL: 'Natural',
  HONEY: 'Honey',
  ANAEROBICO: 'Anaeróbico',
  DOBLE_FERMENTACION: 'Doble fermentación',
  OTRO: 'Otro',
};

export default function EmpresaOfertasLibresPage() {
  const navigate = useNavigate();
  const { listarOfertasLiberadas, aceptarOfertaLiberada, refetch } = useEmpresa();
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState({ ofertas: [], hayMas: false });
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [takingId, setTakingId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [departamentoFiltro, setDepartamentoFiltro] = useState('Todos');

  useEffect(() => {
    const controller = new AbortController();
    listarOfertasLiberadas(page, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult(data);
          setListError('');
          setLoading(false);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setListError(getErrorMessage(error));
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [listarOfertasLiberadas, page, refresh]);

  const reload = () => {
    setLoading(true);
    setRefresh((value) => value + 1);
  };

  const ofertas = result.ofertas || [];
  const departamentos = [
    'Todos',
    ...Array.from(new Set(ofertas.map((o) => o.departamento).filter(Boolean))),
  ];

  const ofertasFiltradas = ofertas.filter((o) => {
    const term = searchTerm.toLowerCase();
    const coincideTexto =
      (o.finca_nombre || '').toLowerCase().includes(term) ||
      (o.variedad || '').toLowerCase().includes(term) ||
      (o.municipio || '').toLowerCase().includes(term) ||
      (o.departamento || '').toLowerCase().includes(term) ||
      (o.caficultor_nombre || '').toLowerCase().includes(term) ||
      (o.codigo_preoferta || '').toLowerCase().includes(term);

    const coincideDep =
      departamentoFiltro === 'Todos' || o.departamento === departamentoFiltro;

    return coincideTexto && coincideDep;
  });

  const handleAceptarLiberada = async (oferta) => {
    setTakingId(oferta.id);
    try {
      await aceptarOfertaLiberada(oferta.id);
      toast.success(
        `¡Oferta ${oferta.codigo_preoferta} asignada a tu empresa! El productor mantiene su vínculo original.`,
        { duration: 4000 }
      );
      setSelected(null);
      await refetch();
      reload();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setTakingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto py-2">
      {/* Cabecera Oficial */}
      <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-amber-50 text-brand-terracota">
              <Store className="w-5 h-5" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-brand-terracota">
              Marketplace B2B
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-stone-900 tracking-tight">
            Ofertas Libres
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Ofertas publicadas por productores sin cuenta y lotes liberados por otras empresas exportadoras.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/empresa/pre-ofertas')}
          className="px-4 py-2.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <Layers className="w-4 h-4 text-brand-terracota" />
          <span>Ver Mis Pre-Ofertas</span>
          <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
        </button>
      </div>

      {/* 1. Ofertas de productores externos sin cuenta */}
      <OfertasProductoresExternos />

      {/* 2. Ofertas liberadas por empresas exportadoras */}
      <section aria-labelledby="ofertas-liberadas" className="space-y-4 rounded-2xl border border-surface-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="ofertas-liberadas" className="text-lg font-bold text-surface-900">
              Ofertas liberadas por empresas
            </h2>
            <p className="mt-1 text-sm text-surface-600">
              Lotes que otra empresa trasladó a Ofertas Libres por capacidad. Al aceptarlos, solo se transfiere la oferta a tu empresa.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={reload} disabled={loading || Boolean(takingId)}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Actualizar
          </Button>
        </div>

        {/* Barra de Filtros y Búsqueda */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex-1 flex flex-col sm:flex-row items-center gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por código, finca, variedad o ubicación..."
                className="w-full pl-9 pr-4 py-2 text-xs border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-700/20"
              />
            </div>

            <select
              value={departamentoFiltro}
              onChange={(e) => setDepartamentoFiltro(e.target.value)}
              className="w-full sm:w-48 px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 text-stone-700"
            >
              {departamentos.map((dep) => (
                <option key={dep} value={dep}>
                  {dep === 'Todos' ? 'Todos los Departamentos' : dep}
                </option>
              ))}
            </select>
          </div>

          <div className="text-xs text-stone-500 font-medium">
            Mostrando <span className="font-bold text-stone-900">{ofertasFiltradas.length}</span> lotes liberados
          </div>
        </div>

        {loading ? (
          <p role="status" className="text-sm text-surface-600">Cargando ofertas liberadas…</p>
        ) : listError ? (
          <p role="alert" className="text-sm text-danger-700">{listError}</p>
        ) : !ofertasFiltradas.length ? (
          <p className="text-sm text-surface-600">Por ahora no hay ofertas liberadas por empresas.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ofertasFiltradas.map((oferta) => (
              <li
                key={oferta.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-surface-200 p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono font-semibold text-brand-terracota">
                        {oferta.codigo_preoferta}
                      </span>
                      <h3 className="font-bold text-surface-900">
                        <button type="button" onClick={() => setSelected(oferta)} className="cursor-pointer text-left hover:text-brand-terracota hover:underline">
                          {oferta.variedad} · {processes[oferta.proceso] || oferta.proceso}
                        </button>
                      </h3>
                    </div>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      Libre
                    </span>
                  </div>

                  <p className="text-sm text-surface-600 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    {oferta.municipio}, {oferta.departamento} · {oferta.finca_nombre}
                  </p>

                  <p className="text-xs text-surface-600">
                    Caficultor: <span className="font-medium text-surface-800">{oferta.caficultor_nombre}</span>
                    {oferta.empresa_origen ? ` · Liberada por ${oferta.empresa_origen}` : ''}
                  </p>

                  <p className="text-sm text-surface-800">
                    {number.format(oferta.cantidad_kg)} kg
                    {oferta.cantidad_cargas ? ` (${number.format(oferta.cantidad_cargas)} cargas)` : ''}
                    <br />
                    <span className="font-semibold">{currency.format(oferta.precio_esperado_cop)}</span>
                  </p>

                  {oferta.vence_en && (
                    <p className="text-xs text-surface-500">
                      Vence el {dateFmt.format(new Date(oferta.vence_en))}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setSelected(oferta)}>Ver detalle</Button>
                  <Button
                  size="sm"
                  loading={takingId === oferta.id}
                  disabled={Boolean(takingId)}
                  onClick={() => handleAceptarLiberada(oferta)}
                  className="self-start"
                  >
                    <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    Aceptar oferta
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {(page > 1 || result.hayMas) && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page === 1 || Boolean(takingId)} onClick={() => { setLoading(true); setPage(page - 1); }}>
              Anterior
            </Button>
            <span className="text-sm">Página {page}</span>
            <Button size="sm" variant="outline" disabled={!result.hayMas || Boolean(takingId)} onClick={() => { setLoading(true); setPage(page + 1); }}>
              Siguiente
            </Button>
          </div>
        )}
        {selected && (
          <DetalleOfertaLibreModal
            isOpen onClose={() => { if (!takingId) setSelected(null); }}
            subtitle={`${selected.codigo_preoferta} · ${selected.variedad}`}
            fields={[
              ['Finca', selected.finca_nombre],
              ['Municipio', selected.municipio],
              ['Departamento', selected.departamento],
              ['Caficultor', selected.caficultor_nombre],
              ['Empresa de origen', selected.empresa_origen],
              ['Proceso', processes[selected.proceso] ?? selected.proceso],
              ['Secado', selected.secado],
              ['Peso total', `${number.format(selected.cantidad_kg)} kg`],
              ['Cargas', selected.cantidad_cargas == null ? null : number.format(selected.cantidad_cargas)],
              ['Precio esperado', currency.format(selected.precio_esperado_cop)],
              ['Vence el', selected.vence_en && dateFmt.format(new Date(selected.vence_en))],
            ]}
          >
            <Button size="sm" variant="ghost" disabled={Boolean(takingId)} onClick={() => setSelected(null)}>Cerrar</Button>
            <Button size="sm" loading={takingId === selected.id} onClick={() => handleAceptarLiberada(selected)}>Aceptar oferta</Button>
          </DetalleOfertaLibreModal>
        )}
      </section>
    </div>
  );
}
