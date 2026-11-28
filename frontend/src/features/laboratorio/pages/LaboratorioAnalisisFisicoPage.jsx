import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card } from '@/components/ui';
import { useLaboratorio } from '@/hooks/useLaboratorio';
import { getErrorMessage } from '@/lib/axios';
import { FlaskConical, Eye, UserPlus, Calendar } from 'lucide-react';
import { QueryState } from '@/components/feedback';
import {
  useAnalisisFisicos,
  useActualizarAnalisisFisico,
  useCatadores,
} from '../hooks/useLaboratorioData';
import {
  ActualizarAnalisisModal,
  VerAnalisisModal,
  AsignarCatadorModal,
} from '../components';

export default function LaboratorioAnalisisFisicoPage() {
  const [searchParams] = useSearchParams();
  const tokenQr = searchParams.get('token');
  const { cargarFlujoPrecinto, registrarAnalisisQr, preofertasAsignadas = [],
    registrarAnalisisPreoferta, asignarCatadoresPreoferta,trillasPendientes=[],registrarEvaluacionTrilla } = useLaboratorio();
  const [preofertaNueva, setPreofertaNueva] = useState(null);
  const [trillaNueva,setTrillaNueva]=useState(null);
  const query = useAnalisisFisicos();
  const analisisList = query.data ?? [];
  const actualizar = useActualizarAnalisisFisico();
  const catadoresQuery = useCatadores();
  const catadores = catadoresQuery.data ?? [];

  const [analisisEditar, setAnalisisEditar] = useState(null);
  const [analisisVer, setAnalisisVer] = useState(null);
  const [analisisAsignar, setAnalisisAsignar] = useState(null);
  const [flujoQr, setFlujoQr] = useState(null);
  const [modalNuevo, setModalNuevo] = useState(false);
  const [errorQr, setErrorQr] = useState('');


  useEffect(() => {
    if (!tokenQr) return;
    let active = true;
    cargarFlujoPrecinto(tokenQr).then((flujo) => {
      if (!active) return;
      setFlujoQr(flujo);
      if (!flujo.analisis) setModalNuevo(true);
    }).catch((err) => { if (active) setErrorQr(getErrorMessage(err)); });
    return () => { active = false; };
  }, [tokenQr, cargarFlujoPrecinto]);

  const guardarNuevo = async (datos) => {
    if(trillaNueva){
      await registrarEvaluacionTrilla(trillaNueva.trilla_id,datos);
    }else if (preofertaNueva) {
      await registrarAnalisisPreoferta(preofertaNueva.id, datos);
    } else if (tokenQr) {
      await registrarAnalisisQr(tokenQr, datos);
      const flujo = await cargarFlujoPrecinto(tokenQr);
      setFlujoQr(flujo);
    }
  };
  const cerrarNuevo = () => {
    setModalNuevo(false);
    setPreofertaNueva(null);
    setTrillaNueva(null);
  };

  const handleUpdate = (actualizado) => actualizar.mutateAsync(actualizado);

  const handleAsignar = (item, catadorIds) => asignarCatadoresPreoferta(item.preoferta_id, catadorIds, item.id);

  if (query.isLoading || query.isError) return <QueryState query={query} />;

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-bold text-surface-900">Evaluación de Calidad — Análisis Físico</h1>
        <p className="text-surface-500 mt-1">
          Control gravimétrico, porcentaje de humedad, factor de rendimiento y recuento de defectos
        </p>
      </div>

      {tokenQr && (
        <div className="rounded-2xl border border-brand-terracota bg-brand-tint p-5">
          <p className="font-bold text-surface-900">Precinto escaneado · {flujoQr?.codigo_preoferta || 'Consultando oferta...'}</p>
          {errorQr && <p role="alert" className="mt-2 text-sm text-danger-700">{errorQr}</p>}
          {flujoQr?.analisis ? (
            <div className="mt-2 space-y-2 text-sm text-surface-700">
              <p>Análisis {flujoQr.analisis.codigo_analisis} registrado el {String(flujoQr.analisis.fecha_analisis).slice(0, 10)}. Resultado: {flujoQr.analisis.es_conforme ? 'Conforme' : 'No conforme'}.</p>
              {analisisList.some((item) => item.id === flujoQr.analisis.id) && (
                <button type="button" onClick={() => setAnalisisVer(analisisList.find((item) => item.id === flujoQr.analisis.id))}
                  className="font-semibold text-brand-terracota underline">Ver detalle del análisis</button>
              )}
            </div>
          ) : flujoQr && <button type="button" onClick={() => setModalNuevo(true)} className="mt-3 rounded-xl bg-brand-terracota px-4 py-2 text-sm font-semibold text-white">Iniciar análisis físico</button>}
          <div className="mt-3"><Link to={`/trazabilidad/${tokenQr}`} className="text-sm text-brand-terracota underline">Volver a la trazabilidad</Link></div>
        </div>
      )}

      {/* Tabla Principal */}
      <Card>
        <h2 className="mb-3 font-semibold text-surface-900">Segunda evaluación · Café recibido para trilla</h2>
        {!trillasPendientes.length&&<p className="text-sm text-surface-500">No hay recepciones de trilla pendientes.</p>}
        {trillasPendientes.map(t=><div key={t.trilla_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-surface-200 py-3">
          <p><strong>{t.codigo_preoferta}</strong><span className="ml-2 text-sm text-surface-600">{Number(t.peso_recibido_kg).toLocaleString('es-CO')} kg recibidos</span></p>
          <button type="button" onClick={()=>{setPreofertaNueva(null);setTrillaNueva(t);setModalNuevo(true);}}
            className="rounded-xl bg-brand-terracota px-4 py-2 text-sm font-semibold text-white">Realizar segunda evaluación</button>
        </div>)}
      </Card>
      <Card>
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-semibold text-surface-900">Preofertas asignadas · Pendientes de análisis físico</h2>
          <button type="button" onClick={() => query.refetch?.()} className="text-sm text-brand-terracota hover:underline">Actualizar</button>
        </div>
        {preofertasAsignadas.length === 0 && <p className="text-sm text-surface-500">No hay preofertas pendientes de análisis físico.</p>}
        {preofertasAsignadas.map((pre) => <div key={pre.id} className="flex items-center justify-between gap-3 border-t border-surface-200 py-3">
          <div><p className="font-mono font-semibold">{pre.codigo_preoferta}</p><p className="text-sm text-surface-600">{pre.estado_flujo}</p></div>
          <button type="button" onClick={() => {
            setPreofertaNueva(pre);
            setTrillaNueva(null);
            setErrorQr('');
            setModalNuevo(true);
          }} className="rounded-xl bg-brand-terracota px-4 py-2 text-sm font-semibold text-white">Realizar análisis físico</button>
        </div>)}
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase bg-surface-50 text-surface-600 border-b border-surface-200">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Código</th>
                <th className="py-3 px-4">Fecha de Registro</th>
                <th className="py-3 px-4">Peso Muestra Analizada</th>
                <th className="py-3 px-4">Responsable</th>
                <th className="py-3 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-200">
              {analisisList.map((item, index) => (
                <tr key={item.id} className="hover:bg-surface-50 transition-colors">
                  <td className="py-3.5 px-4 font-mono text-surface-500 font-medium">
                    {index + 1}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="font-mono font-bold text-surface-900 bg-surface-100 px-2 py-0.5 rounded">
                      {item.codigo}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-surface-600">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-surface-400" />
                      {item.fechaRegistro}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-surface-900">
                    {item.pesoMuestra}
                  </td>
                  <td className="py-3.5 px-4 text-surface-800 font-medium">
                    {item.responsable}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      {/* Botón 1: Realizar análisis físico */}
                      <button
                        type="button"
                        onClick={() => setAnalisisEditar(item)}
                        title={item.estado === 'Completado' ? 'Editar análisis físico' : 'Realizar análisis físico'}
                        aria-label={item.estado === 'Completado' ? 'Editar análisis físico' : 'Realizar análisis físico'}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-surface-200 bg-white text-surface-600 hover:text-primary-600 hover:border-primary-400 hover:bg-primary-50/50 transition-colors shadow-2xs cursor-pointer"
                      >
                        <FlaskConical className="w-5 h-5 text-primary-600" />
                      </button>

                      {/* Botón 2: Ver análisis físico */}
                      <button
                        type="button"
                        onClick={() => setAnalisisVer(item)}
                        title="Ver análisis físico"
                        aria-label="Ver análisis físico"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-surface-200 bg-white text-surface-600 hover:text-primary-600 hover:border-primary-400 hover:bg-primary-50/50 transition-colors shadow-2xs cursor-pointer"
                      >
                        <Eye className="w-5 h-5 text-surface-600" />
                      </button>

                      {/* Botón 3: Asignar un catador */}
                      <button
                        type="button"
                        onClick={() => setAnalisisAsignar(item)}
                        disabled={!item.puedeAsignarCatadores}
                        title={item.puedeAsignarCatadores ? 'Asignar catadores' : 'Este análisis no está disponible para asignar catadores en el flujo actual'}
                        aria-label="Asignar un catador"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-primary-200 bg-primary-50 text-primary-700 hover:bg-primary-100 hover:border-primary-400 transition-colors shadow-2xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <UserPlus className="w-5 h-5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modales */}
      <ActualizarAnalisisModal
        isOpen={!!analisisEditar}
        onClose={() => setAnalisisEditar(null)}
        analisis={analisisEditar}
        nuevo={analisisEditar?.estado !== 'Completado'}
        onSave={handleUpdate}
      />

      <VerAnalisisModal
        isOpen={!!analisisVer}
        onClose={() => setAnalisisVer(null)}
        analisis={analisisVer}
      />

      <AsignarCatadorModal
        key={analisisAsignar?.id || 'sin-analisis'}
        isOpen={!!analisisAsignar}
        onClose={() => setAnalisisAsignar(null)}
        analisis={analisisAsignar}
        catadores={catadores.filter((c) => c.activo && c.laboratorio_id === analisisAsignar?.laboratorio_id)}
        onAsignar={handleAsignar}
      />
      <ActualizarAnalisisModal
        isOpen={modalNuevo}
        nuevo
        analisis={{
          codigo: trillaNueva?.codigo_preoferta ? `${trillaNueva.codigo_preoferta} · Segunda evaluación de trilla` : preofertaNueva?.codigo_preoferta || flujoQr?.codigo_preoferta,
          preoferta_id: preofertaNueva?.id || flujoQr?.preoferta_id,
        }}
        onClose={cerrarNuevo}
        onSave={guardarNuevo}
      />
    </div>
  );
}
