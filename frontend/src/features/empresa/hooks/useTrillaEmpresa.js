import { useCallback, useEffect, useState } from 'react';
import { useEmpresa } from '@/hooks/useEmpresa';
import { resolverLoteTrilla, validarPreparacion, validarRecepcion } from '@/context/empresa/modeloTrilla';

export function useTrillaEmpresa(empresaId, prueba = false) {
  const { cargarTrillaEmpresa, crearTrillaDemo, leerBorradoresTrilla, guardarBorradorTrilla,
    registrarRecepcionTrilla, registrarPreparacionTrilla } = useEmpresa();
  const [demo] = useState(() => prueba ? crearTrillaDemo() : null);
  const [resultado, setResultado] = useState(null);
  const [intento, setIntento] = useState(0);
  const [borradores, setBorradores] = useState(() => leerBorradoresTrilla(empresaId, prueba));
  const reintentar = useCallback(() => setIntento((valor) => valor + 1), []);

  useEffect(() => {
    const actualizar = () => setBorradores(leerBorradoresTrilla(empresaId, prueba));
    window.addEventListener('storage', actualizar);
    window.addEventListener('empresa-trilla-actualizada', actualizar);
    return () => {
      window.removeEventListener('storage', actualizar);
      window.removeEventListener('empresa-trilla-actualizada', actualizar);
    };
  }, [empresaId, prueba, leerBorradoresTrilla]);

  useEffect(() => {
    if (prueba) return;
    const controller = new AbortController();
    cargarTrillaEmpresa(empresaId, controller.signal).then((data) => {
      if (!controller.signal.aborted) setResultado({ empresaId, intento, data });
    }).catch(() => {
      if (!controller.signal.aborted) setResultado({ empresaId, intento, error: 'No se pudo cargar la información de trilla.' });
    });
    return () => controller.abort();
  }, [empresaId, intento, cargarTrillaEmpresa, prueba]);

  const vigente = resultado?.empresaId === empresaId && resultado?.intento === intento ? resultado : null;
  const data = prueba ? demo : vigente?.data;
  const registros = { ...demo?.borradoresIniciales, ...borradores };
  const contenedores = (data?.contenedores ?? []).map((contenedor) => ({
    ...contenedor,
    lotes: contenedor.lotes.map((lote) => resolverLoteTrilla(lote, registros[lote.clave],
      prueba && registros[lote.clave]?.evaluacionPrueba ? [registros[lote.clave].evaluacionPrueba] : data.evaluaciones, data.laboratorios)),
  }));
  const buscar = (clave) => (prueba ? contenedores.flatMap((item) => item.lotes) : data?.lotes || []).find((item) => item.clave === clave);
  const guardarRecepcion = async (clave, recepcion) => {
    if (!prueba) { await registrarRecepcionTrilla(clave,recepcion);reintentar();return; }
    const lote = buscar(clave);
    if (!lote || ['en_trilla', 'consolidado'].includes(lote.estado)) throw new Error('La recepción no se puede modificar durante la trilla.');
    const error = validarRecepcion(recepcion, data.laboratorios);
    if (error) throw new Error(error);
    setBorradores(guardarBorradorTrilla(empresaId, clave, {
      recepcion: { ...recepcion, pesoRecibido: Number(recepcion.pesoRecibido), fecha: new Date().toISOString() },
    }, prueba));
  };
  const guardarPreparacion = async (clave, preparacion, consolidar) => {
    if (!prueba) { await registrarPreparacionTrilla(clave,preparacion,consolidar);reintentar();return; }
    const lote = buscar(clave);
    if (!lote) throw new Error('El lote ya no está disponible.');
    const error = validarPreparacion(lote, preparacion, consolidar);
    if (error) throw new Error(error);
    setBorradores(guardarBorradorTrilla(empresaId, clave, {
      ...registros[clave],
      preparacion: {
        ...preparacion,
        evaluacionId: lote.evaluacion.id,
        estado: consolidar ? 'consolidado' : 'en_trilla',
        actualizadaEn: new Date().toISOString(),
      },
    }, prueba));
  };

  const simularRespuesta = (clave, conforme) => {
    if (!prueba) return;
    const lote = buscar(clave);
    if (!lote?.recepcion || lote.estado !== 'en_evaluacion') return;
    setBorradores(guardarBorradorTrilla(empresaId, clave, {
      ...registros[clave],
      evaluacionPrueba: {
        id: `demo-respuesta-${Date.now()}`, codigo_analisis: 'LAB-SIMULADO',
        preoferta_id: lote.ofertaId, laboratorio_id: lote.recepcion.laboratorioId,
        etapa: 'FASE_2_TRILLADORA_DESTINO', fecha_analisis: new Date().toISOString(),
        es_conforme: conforme, analista_nombre: 'Analista ficticio',
        motivo_no_conformidad: conforme ? null : 'Rechazo simulado para revisar el flujo.',
      },
    }, true));
  };

  return { contenedores,lotes:data?.lotes || [], laboratorios: data?.laboratorios ?? [], cargando: !prueba && !vigente, error: prueba ? null : vigente?.error,
    reintentar, guardarRecepcion, guardarPreparacion, simularRespuesta };
}
