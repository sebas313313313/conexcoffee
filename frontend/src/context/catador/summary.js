export function selectCatadorSummary({ evaluaciones }) {
  const score = ev => ev.puntajeFinal ?? ev.puntaje_final ?? null;
  const completed = evaluaciones.filter(ev => ev.estado === 'Completada');
  const scores = completed.map(score).filter(value => value !== null && value !== '' && Number.isFinite(Number(value))).map(Number);
  const avgSca = scores.length ? (scores.reduce((total, value) => total + value, 0) / scores.length).toFixed(2) : null;
  const stats = [
    { label: 'Puntaje SCA Promedio', value: avgSca === null ? 'Sin datos' : `${avgSca} pts`, change: 'Hojas finalizadas con puntaje', iconName: 'Award' },
    { label: 'Mesas de Catación', value: String(evaluaciones.length), change: `${completed.length} finalizadas`, iconName: 'Coffee' },
    { label: 'Perfiles Destacados', value: String(scores.filter(value => value >= 87).length), change: 'Puntaje registrado de 87 o más', iconName: 'Sparkles' },
    { label: 'Hojas pendientes', value: String(evaluaciones.length - completed.length), change: 'Sesiones por completar', iconName: 'Sliders' },
  ];
  const cataciones = evaluaciones.slice(0, 6).map(ev => ({
    id: ev.id, muestra: ev.codigo, lote: ev.codigoLote, caficultor: ev.caficultor,
    variedad: ev.variedad, proceso: ev.proceso,
    fragancia: ev.puntajes?.fraganciaAroma ?? ev.fragancia ?? 'Sin registrar',
    sabor: ev.puntajes?.sabor ?? ev.sabor ?? 'Sin registrar',
    acidez: ev.puntajes?.acidez ?? ev.acidez ?? 'Sin registrar',
    cuerpo: ev.puntajes?.cuerpo ?? ev.cuerpo ?? 'Sin registrar',
    puntaje_final: score(ev), puntaje: score(ev) === null ? 'Pendiente' : `${score(ev)} pts`,
    notas: ev.notas || 'Sin observaciones registradas',
    estado: ev.estado === 'Completada' ? 'Calificado' : 'Pendiente',
  }));
  return { avgSca, stats, cataciones };
}
