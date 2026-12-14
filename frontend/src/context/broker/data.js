const sources = ['rawContenedores','rawOfertas','rawPedidos','rawCompradores','rawMuestras','rawEnviosMuestras'];
const paidStates = new Set(['ANTICIPO_PAGADO_RESERVADO','PENDIENTE_SALDO_70','PAGADO_TOTAL_AUTORIZADO']);
const cancelled = new Set(['CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO']);

export function selectBrokerData({ rawContenedores = [], rawOfertas = [], rawPedidos = [], rawCompradores = [], rawMuestras = [], rawEnviosMuestras = [], rawEventos = [] }) {
  return {
    contenedores: rawContenedores,
    ofertasLibres: rawOfertas,
    negociaciones: rawPedidos,
    ventas: rawPedidos.filter(pedido => !cancelled.has(pedido.estado)),
    compradores: rawCompradores,
    compradoresRegistrados: rawCompradores,
    pedidosPagados: rawPedidos.filter(pedido => paidStates.has(pedido.estado)),
    muestras: rawMuestras, enviosMuestras: rawEnviosMuestras, eventos: rawEventos,
  };
}

export const brokerData = {
  createInitialState: () => ({ contenedores: [], ofertasLibres: [], negociaciones: [],
    ventas: [], compradores: [], compradoresRegistrados: [], pedidosPagados: [], muestras: [], enviosMuestras: [], eventos: [] }),
  endpoints: {
    rawEventos: { url: '/broker-panel/eventos', strictResponse: true },
    rawContenedores: { url: '/broker-panel/contenedores', allPages: true, strictResponse: true },
    rawOfertas: { url: '/broker-panel/ofertas', strictResponse: true },
    rawPedidos: { url: '/broker-panel/pedidos', strictResponse: true },
    rawCompradores: { url: '/broker-panel/compradores', strictResponse: true },
    rawMuestras: { url: '/broker-panel/muestras', strictResponse: true },
    rawEnviosMuestras: { url: '/broker-panel/muestras/envios', strictResponse: true },
  },
  routes: {...Object.fromEntries(['dashboard','contenedores','ofertas','ventas','compradores','muestras'].map(page => ['/broker/' + page, sources])),
    '/broker/eventos': ['rawEventos']},
  allSources: [...sources,'rawEventos'],
  select: selectBrokerData,
};
