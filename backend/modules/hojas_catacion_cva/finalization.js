import { DomainError } from '../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../utils/errorCatalog.js';

export function assertHojaEditable(hoja, asignacion = null) {
  if (hoja?.puntuacion_catador_individual != null || hoja?.firma_digital_catador || asignacion?.estado === 'COMPLETADA') {
    throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,
      'La hoja de catación ya fue finalizada y solo está disponible para consulta', null, 409);
  }
}
