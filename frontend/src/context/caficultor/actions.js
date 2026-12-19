import toast from 'react-hot-toast';
import axiosClient from '../../config/clienteAxios.js';
import { getErrorMessage } from '../../lib/httpErrors.js';
import { mapFinca, mapLote, mapPreoferta } from '../mappers';

export function createCaficultorActions(state, setters) {
  const { fincas, lotes, variedades, caficultores } = state;
  const { setFincas, setLotes, setPreofertas, setOfertas } = setters;

  const createFinca = async (payload) => {
    try {
      const { data } = await axiosClient.post('/fincas', payload, { strictResponse:true });
      const { certificacion_pdf: _certificacion, ...form } = payload;
      const mapped = mapFinca({ ...form, ...data }, { caficultores, lotes });
      setFincas((prev) => [mapped, ...prev]);
      toast.success('Finca registrada correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateFinca = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/fincas/${id}`, payload, { strictResponse: true });
      setFincas((prev) =>
        prev.map((f) => (f.id === id ? mapFinca(data, { caficultores, lotes }) : f))
      );
      toast.success('Finca actualizada correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const createLote = async (payload) => {
    try {
      const { data } = await axiosClient.post('/lotes-cultivo', payload, { strictResponse: true });
      const mapped = mapLote({ ...payload, ...data }, { fincas, variedades });
      setLotes((prev) => [mapped, ...prev]);
      toast.success('Lote de cultivo registrado correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updateLote = async (id, payload) => {
    try {
      const { data } = await axiosClient.put(`/lotes-cultivo/${id}`, payload, { strictResponse: true });
      setLotes((prev) =>
        prev.map((l) => (l.id === id ? mapLote({ ...l, ...payload, ...data }, { fincas, variedades }) : l))
      );
      toast.success('Lote de cultivo actualizado correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const createPreoferta = async (payload) => {
    try {
      const { data } = await axiosClient.post('/preofertas', payload, { strictResponse:true });
      const { analisis_adjuntos: _adjuntos, ...form } = payload;
      const mapped = mapPreoferta({ ...form, ...data }, { caficultores, fincas, lotes, variedades });
      setPreofertas((prev) => [{ ...mapped, estado: mapped.estadoCaficultor }, ...prev]);
      toast.success('Preoferta creada correctamente');
      return mapped;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const updatePreoferta = async (id, payload) => {
    try {
      const editable = {...payload};
      delete editable.estado;
      delete editable.rawEstado;
      delete editable.secado;
      delete editable.tipoSecado;
      const { data } = await axiosClient.put(`/preofertas/${id}`, editable, { strictResponse:true });
      const mapped = mapPreoferta(data, { caficultores, fincas, lotes, variedades });
      setPreofertas((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...mapped,
                estado: mapped.estadoCaficultor,
              }
            : p
        )
      );
      setOfertas(prev => ['OFERTA_PUBLICADA','CONTRATADA'].includes(mapped.rawEstado)
        ? [{...mapped,estado:mapped.estadoOferta},...prev.filter(item=>item.id!==id)]
        : prev.filter(item=>item.id!==id));
      toast.success('Preoferta actualizada correctamente');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const createOferta = async (payload) => createPreoferta(payload);
  const updateOferta = async (id, payload) => updatePreoferta(id, payload);

  return { createFinca, updateFinca, createLote, updateLote, createPreoferta, updatePreoferta, createOferta, updateOferta };
}
