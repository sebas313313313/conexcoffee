export const GROUP_COUNT = 5;
export const CUPS_PER_GROUP = 5;
export const GROUP_PHASE_COUNT = 9;

export const INITIAL_RESPONSES = {
  nivelTueste: 3, intensidadFragancia: 8, intensidadAroma: 8, descriptoresFragancia: [], notaFragancia: '',
  afectivaFragancia: 7, afectivaAroma: 7, notaAfectivaFragancia: '',
  intensidadSabor: 8, intensidadSaborResidual: 8, descriptoresSabor: [], gustos: [], notaSabor: '',
  afectivoSabor: 7, afectivoSaborResidual: 7, notaAfectivoSabor: '',
  intensidadAcidez: 8, notaAcidez: '', afectivoAcidez: 7,
  intensidadDulzor: 8, notaDulzor: '', afectivoDulzor: 7,
  intensidadBoca: 8, texturas: [], notaBoca: '', afectivoBoca: 7,
  afectivoGlobal: 7, notaGlobal: '',
};

export function createGroups() {
  return Array.from({ length: GROUP_COUNT }, (_, index) => ({
    numero: index + 1, cantidad_tazas: CUPS_PER_GROUP,
    respuestas: structuredClone(INITIAL_RESPONSES), confirmadas: [],
    uniformidad: { tazasNoUniformes: [], tazasDefectuosas: [], tipoDefecto: 'ninguno' },
  }));
}

export function groupComplete(group) {
  return Array.from({ length: GROUP_PHASE_COUNT }, (_, phase) => phase)
    .every((phase) => group.confirmadas.includes(phase));
}

export function updateGroup(groups, index, phase, section, field, value) {
  return groups.map((group, position) => position !== index ? group : {
    ...group,
    [section]: { ...group[section], [field]: typeof value === 'function' ? value(group[section][field]) : value },
    confirmadas: group.confirmadas.filter((confirmed) => confirmed !== phase),
  });
}

/** Completa todas las fases del grupo actual antes de avanzar al siguiente. */
export function confirmGroupPhase(groups, index, phase) {
  const updated = groups.map((group, position) => position === index
    ? { ...group, confirmadas: [...new Set([...group.confirmadas, phase])] } : group);
  for (let offset = 0; offset < GROUP_COUNT; offset++) {
    const nextIndex = (index + offset) % GROUP_COUNT;
    const pending = Array.from({ length: GROUP_PHASE_COUNT }, (_, number) => number)
      .find((number) => !updated[nextIndex].confirmadas.includes(number));
    if (pending !== undefined) return { grupos: updated, indiceGrupo: nextIndex, fase: pending };
  }
  return { grupos: updated, indiceGrupo: index, fase: GROUP_PHASE_COUNT };
}

export function groupScore(group) {
  const r = group.respuestas;
  const sum = r.afectivaFragancia + r.afectivaAroma + r.afectivoSabor + r.afectivoSaborResidual
    + r.afectivoAcidez + r.afectivoDulzor + r.afectivoBoca + r.afectivoGlobal;
  const { tazasNoUniformes, tazasDefectuosas, tipoDefecto } = group.uniformidad;
  const severity = { fenolico: 4, papa: 4, mohoso: 3 }[tipoDefecto] || 2;
  const penalty = tazasNoUniformes.length * 2 + (tipoDefecto === 'ninguno' ? 0 : tazasDefectuosas.length * severity);
  return Math.round(Math.max(0, Math.min(100, sum / 72 * 100 - penalty)) * 100) / 100;
}

export function groupedDetail(groups, finalNote = '') {
  return { version: 2, estructura: '5_GRUPOS_DE_5_TAZAS', cantidad_grupos: GROUP_COUNT,
    tazas_por_grupo: CUPS_PER_GROUP,
    grupos: groups.map((group) => ({ ...group, puntuacion: groupScore(group) })), notaFinal: finalNote };
}
