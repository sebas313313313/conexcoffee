import { claveLoteTrilla } from './modeloTrilla.js';

/** Escenario ficticio aislado de ventas, informes y borradores operativos. */
export function crearTrillaDemo() {
  const laboratorioId = 'demo-trilla-lab';
  const antes = (horas) => new Date(Date.now() - horas * 3600000).toISOString();
  const escenarios = [
    { ofertaId: 'demo-trilla-o1', codigo: 'TRI-001', caficultor: 'María Fernanda López', finca: 'Finca El Recuerdo', variedad: 'Castillo', kilosVendidos: 1250, estado: 'pendiente' },
    { ofertaId: 'demo-trilla-o2', codigo: 'TRI-002', caficultor: 'Carlos Alberto Muñoz', finca: 'Finca La Esperanza', variedad: 'Caturra', kilosVendidos: 875, estado: 'en_evaluacion' },
    { ofertaId: 'demo-trilla-o3', codigo: 'TRI-003', caficultor: 'Ana Lucía Pérez', finca: 'Finca Buenos Aires', variedad: 'Bourbon rosado', kilosVendidos: 1000, estado: 'aprobado' },
    { ofertaId: 'demo-trilla-o4', codigo: 'TRI-004', caficultor: 'Jorge Enrique Rojas', finca: 'Finca El Mirador', variedad: 'Colombia', kilosVendidos: 700, estado: 'rechazado' },
    { ofertaId: 'demo-trilla-o5', codigo: 'TRI-005', caficultor: 'Diana Carolina Torres', finca: 'Finca Villa Clara', variedad: 'Geisha', kilosVendidos: 1500, estado: 'en_trilla' },
    { ofertaId: 'demo-trilla-o6', codigo: 'TRI-006', caficultor: 'Luis Fernando García', finca: 'Finca La Pradera', variedad: 'Tabi', kilosVendidos: 1250, estado: 'consolidado' },
  ];
  const borradoresIniciales = {};
  const evaluaciones = [];
  const lotes = escenarios.map(({ estado, ...lote }, index) => {
    const contenedorId = index < 4 ? 'demo-trilla-c1' : 'demo-trilla-c2';
    const clave = claveLoteTrilla(contenedorId, lote.ofertaId);
    const malla = index === 2 || index === 4 ? '17' : '16';
    const norma = 'Especificación comercial de prueba';
    if (estado !== 'pendiente') borradoresIniciales[clave] = {
      recepcion: { pesoRecibido: lote.kilosVendidos, laboratorioId, fecha: antes(48), observaciones: 'Recepción ficticia para revisar el flujo de preparación.' },
    };
    if (['aprobado', 'rechazado', 'en_trilla', 'consolidado'].includes(estado)) {
      const evaluacionId = `demo-trilla-e${index}`;
      evaluaciones.push({
        id: evaluacionId, codigo_analisis: `LAB-TR-${String(index + 1).padStart(3, '0')}`,
        preoferta_id: lote.ofertaId, laboratorio_id: laboratorioId, etapa: 'FASE_2_TRILLADORA_DESTINO',
        fecha_analisis: antes(24), es_conforme: estado !== 'rechazado', analista_nombre: 'Laura Gómez · Analista de prueba',
        humedad_porcentaje: estado === 'rechazado' ? 13.1 : 10.8,
        densidad_g_l: 730, motivo_no_conformidad: estado === 'rechazado' ? 'Ejemplo ficticio: humedad fuera de la especificación acordada.' : null,
      });
      if (['en_trilla', 'consolidado'].includes(estado)) borradoresIniciales[clave].preparacion = {
        estado, evaluacionId, malla, norma, empaqueKg: 25,
        excelsoKg: estado === 'consolidado' ? 1000 : '', pasillasKg: estado === 'consolidado' ? 85 : '',
        observaciones: 'Preparación ficticia para visualizar la interfaz.', actualizadaEn: antes(12),
      };
    }
    return { ...lote, clave, malla, norma, identificacion: `DEMO-${index + 1}`, pedidos: [`PED-PRUEBA-${index + 1}`] };
  });
  return {
    contenedores: [
      { id: 'demo-trilla-c1', codigo: 'CONT-TRILLA-001', destino: 'Argentina · Buenos Aires', estado: 'LLENO_CERRADO', lotes: lotes.slice(0, 4) },
      { id: 'demo-trilla-c2', codigo: 'CONT-TRILLA-002', destino: 'Alemania · Hamburgo', estado: 'EN_PREPARACION_PUERTO', lotes: lotes.slice(4) },
    ],
    laboratorios: [{ id: laboratorioId, nombre_laboratorio: 'Laboratorio de Calidad · Prueba', activo: true }],
    evaluaciones,
    borradoresIniciales,
  };
}
