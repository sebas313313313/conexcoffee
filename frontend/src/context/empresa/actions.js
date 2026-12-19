import toast from 'react-hot-toast';
import axiosClient from '../../config/clienteAxios.js';
import { getErrorMessage } from '../../lib/httpErrors.js';
import { mapCaficultor, mapPreoferta, mapTecnico, mapLaboratorio, mapBroker, mapMuestraYAnalisisFisico, mapContenedor } from '../mappers';
import { crearDetalleSensorial, vincularFichaMuestra } from '../muestras/detalle.js';

export const descargarDocumentoPreoferta = async (id, tipo) => (await axiosClient.get(`/preofertas/${id}/documentos-empresa/${tipo}`, {
  responseType: 'blob', strictResponse: true,
})).data;

export function createEmpresaActions(state, setters, refetch) {
  const consultarDetallePreoferta=async(id,signal)=>(await axiosClient.get(`/preofertas/${id}/detalle-empresa`,{signal,strictResponse:true})).data;
  const consultarResultadosLaboratorio = async (id) => {
    const { data } = await axiosClient.get(`/preofertas/${id}/resultados-laboratorio`, { strictResponse: true });
    return data;
  };
  const { caficultores, laboratorios, preofertas, fincas, lotes, variedades } = state;
  const { setBrokers, setCaficultores, setContenedores, setLaboratorios, setMuestras, setPreofertas, setOfertas, setOfertasLibres, setTecnicos } = setters;

  // ── BROKERS ────────────────────────────────────────────────────────────────
  const createBroker = async (payload) => {
    try {
      const { data } = await axiosClient.post('/brokers', payload, { strictResponse: true });
      const mapped = mapBroker({ ...data, correo: payload.correo });
      setBrokers((prev) => [mapped, ...prev]);
      toast.success('Broker registrado correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateBroker = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/brokers/${id}`, payload, { strictResponse: true });
      setBrokers((prev) => prev.map((b) => (b.id === id ? mapBroker({ ...b, ...payload, ...data }) : b)));
      toast.success('Broker actualizado correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  // ── CAFICULTORES ───────────────────────────────────────────────────────────
  const createCaficultor = async (payload) => {
    try {
      const { data } = await axiosClient.post('/caficultores', payload, { strictResponse: true });
      const mapped = mapCaficultor({ ...data, correo: payload.correo }, { fincas });
      setCaficultores((prev) => [mapped, ...prev]);
      toast.success('Caficultor registrado correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateCaficultor = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/caficultores/${id}`, payload);
      setCaficultores((prev) =>
        prev.map((c) => (c.id === id ? mapCaficultor({ ...c, ...payload, ...data }, { fincas }) : c))
      );
      toast.success('Caficultor actualizado correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  // ── CONTENEDORES ───────────────────────────────────────────────────────────
  const createContenedor = async (payload) => {
    try {
      const { data } = await axiosClient.post('/contenedores-virtuales', payload,{strictResponse:true});
      const mapped = mapContenedor({ ...payload, ...data }, { preofertas, fincas, lotes, variedades, caficultores });
      setContenedores((prev) => [mapped, ...prev]);
      toast.success('Contenedor creado correctamente');
      await refetch?.();
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateContenedor = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/contenedores-virtuales/${id}`, payload, { strictResponse: true });
      setContenedores((prev) =>
        prev.map((c) =>
          c.id === id
            ? mapContenedor(data, { preofertas, fincas, lotes, variedades, caficultores })
            : c
        )
      );
      toast.success('Contenedor actualizado correctamente');
      await refetch?.();
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const contenedorOperation=async(path,method,payload,message)=>{
    try{
      const {data}=await axiosClient.request({url:path,method,data:payload,strictResponse:true});
      await refetch?.();toast.success(message);return data;
    }catch(err){toast.error(getErrorMessage(err));throw err;}
  };
  const asignarOfertasContenedor=(id,ids)=>contenedorOperation(`/contenedores-virtuales/${id}/ofertas`,'post',{pedido_ids:ids},'Sacos del pedido asignados al contenedor');
  const retirarOfertaContenedor=(id,preId)=>contenedorOperation(`/contenedores-virtuales/${id}/ofertas/${preId}`,'delete',undefined,'Oferta retirada del contenedor');
  const cambiarEstadoContenedor=(id,estado)=>contenedorOperation(`/contenedores-virtuales/${id}/estado`,'patch',{estado},'Estado logístico actualizado');
  const eliminarContenedor=(id)=>contenedorOperation(`/contenedores-virtuales/${id}`,'delete',undefined,'Contenedor eliminado');

  // ── LABORATORIOS ───────────────────────────────────────────────────────────
  const createLaboratorio = async (payload) => {
    try {
      const { data } = await axiosClient.post('/laboratorios', payload);
      const mapped = mapLaboratorio({ ...payload, ...data });
      setLaboratorios((prev) => [mapped, ...prev]);
      toast.success('Laboratorio registrado correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateLaboratorio = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/laboratorios/${id}`, payload);
      setLaboratorios((prev) =>
        prev.map((l) => (l.id === id ? mapLaboratorio({ ...l, ...payload, ...data }) : l))
      );
      toast.success('Laboratorio actualizado correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  // ── MUESTRAS ───────────────────────────────────────────────────────────────
  const createMuestra = async (payload) => {
    try {
      const { data } = await axiosClient.post('/evaluaciones-fisicas', payload);
      const registro = { ...payload, ...data };
      const muestra = mapMuestraYAnalisisFisico(
        registro,
        { preofertas, caficultores, fincas, lotes, variedades, laboratorios }
      );
      const mapped = {
        ...muestra,
        fichaDetalle: vincularFichaMuestra({ ...registro, estado: muestra.estadoMuestraLab }, {
          preofertas, caficultores, fincas, variedades, laboratorios, inspecciones: [],
        }),
        detalleSensorial: crearDetalleSensorial(registro.id, [], []),
      };
      setMuestras((prev) => [mapped, ...prev]);
      toast.success('Muestra registrada correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateMuestra = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/evaluaciones-fisicas/${id}`, payload);
      setMuestras((prev) =>
        prev.map((m) =>
          m.id === id
            ? mapMuestraYAnalisisFisico(
                { ...m, ...payload, ...data },
                { preofertas, caficultores, fincas, lotes, variedades, laboratorios }
              )
            : m
        )
      );
      toast.success('Muestra actualizada correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  // ── PREOFERTAS & OFERTAS ───────────────────────────────────────────────────
  const createPreoferta = async (payload) => {
    try {
      const { data } = await axiosClient.post('/preofertas', payload);
      const mapped = mapPreoferta({ ...payload, ...data }, { caficultores, fincas, lotes, variedades });
      setPreofertas((prev) => [{ ...mapped, estado: mapped.estadoEmpresa }, ...prev]);
      setOfertas((prev) => [{ ...mapped, estado: mapped.estadoOferta }, ...prev]);
      setOfertasLibres((prev) => [{ ...mapped, estado: mapped.estadoLibre }, ...prev]);
      toast.success('Preoferta registrada correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const asignarTecnico = async (id, tecnicoId) => {
    try {
      const { data } = await axiosClient.patch(`/preofertas/${id}/asignar-tecnico`, {
        asistente_tecnico_id: tecnicoId,
      }, { strictResponse: true });
      const tecnico = state.tecnicos.find((t) => t.id === data.asistente_tecnico_id);
      setPreofertas((prev) => prev.map((p) => p.id === id ? {
        ...p,
        asistente_tecnico_id: data.asistente_tecnico_id,
        tecnico_asignado: tecnico ? `${tecnico.primer_nombre} ${tecnico.primer_apellido}` : null,
        estado: data.estado === 'PENDIENTE_EVALUACION_LAB' ? 'En evaluación de laboratorio' : 'Asignada',
        rawEstado: data.estado,
      } : p));
      toast.success('Preoferta asignada al asistente técnico');
      await refetch?.();
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const asignarLaboratorio = async (id, laboratorioId) => {
    try {
      await axiosClient.patch(`/preofertas/${id}/asignar-laboratorio`, { laboratorio_id: laboratorioId }, { strictResponse: true });
      await refetch?.();
      toast.success('Preoferta asignada al laboratorio para análisis físico');
    } catch (err) { toast.error(getErrorMessage(err)); throw err; }
  };

  const decidirCompra = async (id, decision, motivo, configuracion) => {
    try {
      await axiosClient.post(`/preofertas/${id}/decision`, { ...configuracion, decision, motivo }, { strictResponse: true });
      await refetch?.();
      toast.success(decision === 'PUBLICAR' ? 'Oferta publicada para los compradores' : 'Preoferta no aprobada para publicación');
    } catch (err) { toast.error(getErrorMessage(err)); throw err; }
  };

  const updatePreoferta = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/preofertas/${id}`, payload);
      setPreofertas((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...mapPreoferta({ ...p, ...payload, ...data }, { caficultores, fincas, lotes, variedades }),
                ...payload,
              }
            : p
        )
      );
      toast.success('Preoferta actualizada correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const createOferta = async (payload) => {
    return createPreoferta(payload);
  };

  const updateOferta = async (id, payload) => {
    await updatePreoferta(id, payload);
    setOfertas((prev) => prev.map((o) => (o.id === id ? { ...o, ...payload } : o)));
  };

  const updateOfertaLibre = async (id, payload) => {
    await updatePreoferta(id, payload);
    setOfertasLibres((prev) => prev.map((o) => (o.id === id ? { ...o, ...payload } : o)));
  };

  // ── TECNICOS ───────────────────────────────────────────────────────────────
  const createTecnico = async (payload) => {
    try {
      const { data } = await axiosClient.post('/asistentes-tecnicos', payload);
      const mapped = mapTecnico({ ...payload, ...data });
      setTecnicos((prev) => [mapped, ...prev]);
      toast.success('Técnico registrado correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateTecnico = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/asistentes-tecnicos/${id}`, payload);
      setTecnicos((prev) => prev.map((t) => (t.id === id ? mapTecnico({ ...t, ...payload, ...data }) : t)));
      toast.success('Técnico actualizado correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  return { consultarDetallePreoferta, consultarResultadosLaboratorio, asignarOfertasContenedor,retirarOfertaContenedor,cambiarEstadoContenedor,eliminarContenedor,asignarLaboratorio, decidirCompra, asignarTecnico, createBroker, updateBroker, createCaficultor, updateCaficultor, createContenedor, updateContenedor, createLaboratorio, updateLaboratorio, createMuestra, updateMuestra, createPreoferta, updatePreoferta, createOferta, updateOferta, updateOfertaLibre, createTecnico, updateTecnico };
}
