export const estadosTrilla = {
  pendiente: 'Pendiente de recepción',
  en_evaluacion: 'En evaluación',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  en_trilla: 'En trilla',
  consolidado: 'Listo para contenedor',
};

const preparables = new Set(['LLENO_CERRADO', 'EN_PREPARACION_PUERTO']);
const estadosVendidos = new Set(['ANTICIPO_PAGADO_RESERVADO', 'PENDIENTE_SALDO_70', 'PAGADO_TOTAL_AUTORIZADO']);
const excluidos = new Set(['CANCELADO', 'REEMBOLSADO', 'LOTE_SUSTITUIDO']);
const indice = (items) => new Map(items.map((item) => [String(item.id), item]));
const porFecha = (a, b) => Date.parse(b.fecha_analisis) - Date.parse(a.fecha_analisis)
  || (Date.parse(b.fecha_creacion) || 0) - (Date.parse(a.fecha_creacion) || 0);

export const claveLoteTrilla = (contenedorId, ofertaId) => `${contenedorId}:${ofertaId}`;

/** La venta pertenece al par contenedor/preoferta, nunca a todas las ofertas del contenedor. */
export function seleccionarContenedoresTrilla({ empresaId, contenedores, pedidos, pagos, preofertas, caficultores, fincas, variedades }) {
  const ofertas = indice(preofertas);
  const productores = indice(caficultores);
  const lugares = indice(fincas);
  const cafes = indice(variedades);
  const pagosConfirmados = new Set(pagos.filter((pago) => pago.estado_pago === 'EXITOSO' && Number(pago.monto_usd) > 0)
    .map((pago) => String(pago.pedido_id)));

  return contenedores.filter((contenedor) => String(contenedor.empresa_exportadora_id) === String(empresaId)
    && preparables.has(contenedor.estado)).flatMap((contenedor) => {
    const vendidos = new Map();
    for (const pedido of pedidos) {
      if (String(pedido.contenedor_id) !== String(contenedor.id) || excluidos.has(pedido.estado)
        || !(estadosVendidos.has(pedido.estado) || pagosConfirmados.has(String(pedido.id)))) continue;
      const kilos = Number(pedido.total_kilos);
      const oferta = ofertas.get(String(pedido.preoferta_id));
      if (!oferta || !Number.isFinite(kilos) || kilos <= 0) continue;
      const existente = vendidos.get(String(oferta.id));
      if (existente) {
        existente.kilosVendidos += kilos;
        existente.pedidos.push(pedido.codigo_pedido || pedido.id);
        continue;
      }
      const productor = productores.get(String(oferta.caficultor_id));
      vendidos.set(String(oferta.id), {
        clave: claveLoteTrilla(contenedor.id, oferta.id),
        ofertaId: oferta.id,
        codigo: oferta.codigo_preoferta,
        caficultor: [productor?.nombres, productor?.apellidos].filter(Boolean).join(' ') || 'Sin información del caficultor',
        identificacion: productor?.numero_documento,
        telefono: productor?.telefono_movil,
        finca: lugares.get(String(oferta.finca_id))?.nombre_finca,
        variedad: cafes.get(String(oferta.variedad_id))?.nombre,
        kilosVendidos: kilos,
        pedidos: [pedido.codigo_pedido || pedido.id],
        malla: oferta.malla_seleccionada ?? oferta.malla ?? '',
        norma: oferta.norma ?? '',
      });
    }
    return vendidos.size ? [{
      id: contenedor.id,
      codigo: contenedor.codigo_contenedor,
      destino: contenedor.pais_destino,
      estado: contenedor.estado,
      lotes: [...vendidos.values()],
    }] : [];
  });
}

export function resolverLoteTrilla(lote, registro = {}, evaluaciones = [], laboratorios = []) {
  registro = registro && typeof registro === 'object' ? registro : {};
  const recepcion = registro.recepcion;
  // Una evaluación inicial o anterior a la recepción no autoriza una nueva trilla.
  const evaluacion = recepcion && evaluaciones.filter((item) => String(item.preoferta_id) === String(lote.ofertaId)
    && item.etapa === 'FASE_2_TRILLADORA_DESTINO'
    && String(item.laboratorio_id) === String(recepcion.laboratorioId)
    && Date.parse(item.fecha_analisis) >= Date.parse(recepcion.fecha)).sort(porFecha)[0];
  let estado = !recepcion ? 'pendiente' : 'en_evaluacion';
  if (evaluacion?.es_conforme === true) estado = 'aprobado';
  if (evaluacion?.es_conforme === false) estado = 'rechazado';
  // Si el laboratorio corrige/rechaza el informe, se bloquea incluso una preparación ya iniciada.
  const preparacionVigente = estado === 'aprobado' && registro.preparacion?.evaluacionId === evaluacion?.id;
  if (preparacionVigente && registro.preparacion.estado === 'en_trilla') estado = 'en_trilla';
  if (preparacionVigente && registro.preparacion.estado === 'consolidado') estado = 'consolidado';
  return {
    ...lote, recepcion, evaluacion,
    preparacion: registro.preparacion,
    estado,
    laboratorio: laboratorios.find((item) => String(item.id) === String(recepcion?.laboratorioId))?.nombre_laboratorio,
    malla: registro.preparacion?.malla || recepcion?.malla || lote.malla,
    norma: registro.preparacion?.norma || recepcion?.norma || lote.norma,
  };
}

export function validarRecepcion(recepcion, laboratorios) {
  if (!Number.isFinite(Number(recepcion.pesoRecibido)) || Number(recepcion.pesoRecibido) <= 0) return 'Ingresa un peso recibido mayor que cero.';
  if (!laboratorios.some((item) => String(item.id) === String(recepcion.laboratorioId) && item.activo !== false)) return 'Selecciona un laboratorio disponible.';
  return null;
}

export function validarPreparacion(lote, datos, consolidar = false) {
  if (!['aprobado', 'en_trilla'].includes(lote.estado)) return 'Se necesita una evaluación de segunda fase aprobada para iniciar la trilla.';
  if (!Number.isInteger(Number(datos.malla)) || Number(datos.malla) < 1 || Number(datos.malla) > 100) return 'Indica la malla de trilla.';
  if (!String(datos.norma ?? '').trim()) return 'Indica la norma aplicable a este lote.';
  if (![25, 35, 70].includes(Number(datos.empaqueKg))) return 'Selecciona el empaque de 25, 35 o 70 kg.';
  if (!consolidar && datos.excelsoKg === '' && datos.pasillasKg === '') return null;
  const excelso = Number(datos.excelsoKg);
  const pasillas = Number(datos.pasillasKg);
  if (datos.excelsoKg === '' || !Number.isFinite(excelso) || excelso <= 0) return 'Ingresa los kilos de café excelso.';
  if (datos.pasillasKg === '' || !Number.isFinite(pasillas) || pasillas < 0) return 'Ingresa el peso de pasillas; puede ser cero.';
  if (excelso + pasillas > Number(lote.recepcion?.pesoRecibido) + 0.001) return 'La suma de excelso y pasillas supera el peso recibido.';
  return null;
}
