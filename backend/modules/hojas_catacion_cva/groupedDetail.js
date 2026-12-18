import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';

const invalid = () => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
  'Completa todas las fases de la muestra de cinco tazas antes de enviar', null, 422);

/** Una hoja corresponde a una muestra de la reunión: un grupo de cinco tazas. */
export function validateGroupedDetail(detail) {
  if (detail?.version !== 3) throw invalid();
  if (detail.estructura !== 'MUESTRA_5_TAZAS' || detail.cantidad_grupos !== 1 || detail.tazas_por_grupo !== 5
    || !Array.isArray(detail.grupos) || detail.grupos.length !== 1) throw invalid();
  const affective = ['afectivaFragancia', 'afectivaAroma', 'afectivoSabor', 'afectivoSaborResidual',
    'afectivoAcidez', 'afectivoDulzor', 'afectivoBoca', 'afectivoGlobal'];
  for (let index = 0; index < 1; index++) {
    const group = detail.grupos[index];
    if (group?.numero !== index + 1 || group.cantidad_tazas !== 5 || !group.respuestas
      || !Array.isArray(group.confirmadas) || group.confirmadas.length !== 9
      || !Array.from({ length: 9 }, (_, n) => n).every((n) => group.confirmadas.includes(n))
      || affective.some((field) => !Number.isFinite(group.respuestas[field]) || group.respuestas[field] < 1 || group.respuestas[field] > 9)
      || !Number.isFinite(group.puntuacion) || group.puntuacion < 0 || group.puntuacion > 100) throw invalid();
    const uniformity = group.uniformidad;
    if (!uniformity || !['ninguno', 'mohoso', 'fenolico', 'papa'].includes(uniformity.tipoDefecto)) throw invalid();
    for (const field of ['tazasNoUniformes', 'tazasDefectuosas']) {
      const cups = uniformity[field];
      if (!Array.isArray(cups) || cups.length > 5 || new Set(cups).size !== cups.length
        || cups.some((n) => !Number.isInteger(n) || n < 1 || n > 5)) throw invalid();
    }
    if (uniformity.tazasDefectuosas.length && uniformity.tipoDefecto === 'ninguno') throw invalid();
  }
}
