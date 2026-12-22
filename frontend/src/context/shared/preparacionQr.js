import axiosClient from '../../config/clienteAxios.js';

export function createPreparacionQrActions() {
  const cargarQrPreoferta = async preofertaId => {
    const rows = [];
    let page = 1, total = 1;
    do {
      const { data, meta } = await axiosClient.get('/inventario-precintos-qr', { params: { page, limit: 100, preoferta_id: preofertaId }, strictResponse: true });
      rows.push(...data); total = meta?.totalPages || 1; page++;
    } while (page <= total);
    return rows;
  };
  const prepararQrPreoferta = async payload => {
    const { data } = await axiosClient.post('/inventario-precintos-qr/preparar-preoferta', payload, { strictResponse: true });
    return data;
  };
  const imprimirQrPreoferta = async rows => {
    const result = [];
    for (let i = 0; i < rows.length; i += 100) {
      const items = rows.slice(i, i + 100).map(r => ({ id: r.id,
        label: [r.codigo_oferta, r.tipo_precinto === 'MUESTRA' ? (r.muestra_destino === 'LABORATORIO' ? 'Muestra laboratorio' : 'Muestra comercial / país del broker') : 'Saco ' + r.numero_saco_consecutivo + ' · ' + r.peso_neto_kg + ' kg', r.codigo_suncho_precinto].filter(Boolean).join(' · '),
        data: r.url_publica_trazabilidad }));
      const { data } = await axiosClient.post('/qr/batch', { items }, { strictResponse: true });
      result.push(...data.items);
    }
    return result;
  };
  return { cargarQrPreoferta, prepararQrPreoferta, imprimirQrPreoferta };
}
