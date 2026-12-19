import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, FlaskConical, PackageCheck } from 'lucide-react';
import useAuth from '@/hooks/useAuth';
import useTrazabilidad from '@/hooks/useTrazabilidad';
import { getErrorMessage } from '@/lib/httpErrors.js';
import FichaPublica from '../components/FichaPublica';
import { esTokenTrazabilidad } from '@/context/trazabilidad/consulta';

function AccionTecnico({ token, flujo }) {
  if (flujo.tipo_precinto === 'MUESTRA') return <div className="space-y-3 rounded-2xl border border-brand-terracota bg-brand-tint p-5">
    <h2 className="font-bold text-surface-900">Precinto de muestra</h2>
    <p className="text-sm text-surface-600">{flujo.estado === 'VINCULADO_A_MUESTRA' ? `Muestra ${flujo.muestra_destino?.toLowerCase()} vinculada a ${flujo.codigo_preoferta}.` : 'Vincula este precinto a la muestra de laboratorio o comercial desde la inspección en finca.'}</p>
    <Link to={`/tecnico/precintos?token=${encodeURIComponent(token)}`} className="inline-flex items-center gap-2 font-semibold text-brand-terracota">Ir a muestras y sacos<ArrowRight className="h-4 w-4" /></Link>
  </div>;
  const pendiente = flujo.estado === 'EN_CUSTODIA_TECNICO';
  const puedeCorregir = flujo.estado === 'VINCULADO_A_SACO' && flujo.estado_saco === 'SELLADO_EN_FINCA';
  return (
    <div className="rounded-2xl border border-brand-terracota bg-brand-tint p-5">
      <div className="flex items-center gap-2 font-bold text-surface-900"><PackageCheck className="h-5 w-5 text-brand-terracota" />Trabajo del asistente técnico</div>
      <p className="mt-2 text-sm text-surface-600">{pendiente ? 'Este precinto está bajo tu custodia. Vincúlalo al saco y a la oferta en la finca.' : puedeCorregir ? `Vinculado a la oferta ${flujo.codigo_preoferta}. Puedes corregir la oferta asociada o el peso del saco.` : `Vinculado a la oferta ${flujo.codigo_preoferta}. El saco ya salió de finca y su vinculación no puede corregirse aquí.`}</p>
      {(pendiente || puedeCorregir) && <Link to={`/tecnico/precintos?token=${encodeURIComponent(token)}${pendiente ? '' : '&editar=1'}`}
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-terracota px-4 py-2 font-semibold text-white">
        {pendiente ? 'Vincular saco' : 'Revisar vinculación'}<ArrowRight className="h-4 w-4" />
      </Link>}
    </div>
  );
}

function AccionLaboratorio({ flujo, token }) {
  const analisis = flujo.analisis;
  return (
    <div className="rounded-2xl border border-brand-terracota bg-brand-tint p-5">
      <div className="flex items-center gap-2 font-bold text-surface-900"><FlaskConical className="h-5 w-5 text-brand-terracota" />Trabajo de laboratorio</div>
      <p className="mt-2 text-sm text-surface-600">{analisis ? `El análisis ${analisis.codigo_analisis} ya fue registrado. Puedes revisar su resultado.` : 'Esta oferta aún no tiene un análisis físico registrado por tu laboratorio.'}</p>
      <Link to={`/laboratorio/analisis-fisico?token=${encodeURIComponent(token)}&preoferta=${encodeURIComponent(flujo.preoferta_id)}`}
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-terracota px-4 py-2 font-semibold text-white">
        {analisis ? 'Ver análisis' : 'Iniciar análisis físico'}<ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}

export default function TrazabilidadPage() {
  const { token } = useParams();
  const { role, isLoading: authLoading } = useAuth();
  const { ficha, flujo, loading, error, errorFlujo, cargar } = useTrazabilidad();
  useEffect(() => {
    const controller=new AbortController();
    if (!authLoading && esTokenTrazabilidad(token)) cargar(token, role,controller.signal);
    return ()=>controller.abort();
  }, [authLoading, token, role, cargar]);

  const noDisponible = <section className="mx-auto mt-32 mb-8 max-w-3xl space-y-3 rounded-2xl border border-surface-200 bg-white p-6">
    <h1 className="text-xl font-bold text-surface-900">Ficha de trazabilidad no disponible</h1>
    <p className="text-sm text-surface-600">El QR puede ser incorrecto o el precinto aún no tiene un saco o una muestra vinculada. Revisa el código con la empresa responsable.</p>
    <Link to="/ofertas" className="inline-block font-semibold text-brand-terracota">Ver ofertas de café</Link>
  </section>;
  if (!esTokenTrazabilidad(token)) return noDisponible;
  if (authLoading || loading) return <div className="mx-auto max-w-5xl px-8 pt-32 pb-8 text-center text-surface-600">Consultando trazabilidad...</div>;
  if (error?.response?.status === 404) return noDisponible;
  if (error) return <div role="alert" className="mx-auto mt-32 mb-8 max-w-5xl space-y-3 rounded-xl bg-danger-50 p-6 text-danger-700"><p>{getErrorMessage(error)}</p><button type="button" onClick={()=>cargar(token,role)} className="font-semibold underline">Reintentar</button></div>;
  if (!ficha && !flujo) return noDisponible;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 pt-32 pb-8 sm:px-6">
      <div className="flex justify-end"><button type="button" onClick={()=>cargar(token,role)} className="rounded-xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-surface-700">Actualizar ficha</button></div>
      {errorFlujo && <p role="alert" className="rounded-xl bg-surface-50 p-4 text-sm text-surface-700">La ficha pública está disponible, pero no se pudieron cargar las acciones de tu rol. Actualiza para reintentarlo.</p>}
      {flujo && role === 'tecnico' && <AccionTecnico token={token} flujo={flujo} />}
      {flujo && role === 'laboratorio' && <AccionLaboratorio flujo={flujo} token={token} />}
      {ficha && <FichaPublica ficha={ficha} />}
    </main>
  );
}
