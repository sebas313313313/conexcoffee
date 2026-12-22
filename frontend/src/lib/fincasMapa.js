import { coordenadasFinca } from './ubicacionFinca.js';

export const departamentoClave = value => String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-CO');

export function departamentosFincas(fincas) {
  const groups = new Map();
  for (const finca of fincas) {
    const key = departamentoClave(finca.departamento) || '__sin_departamento__';
    const group = groups.get(key) || { id: key, nombre: String(finca.departamento || '').trim() || 'Sin departamento', cantidad: 0 };
    group.cantidad++;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a,b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function filtrarFincasDepartamento(fincas, departamento) {
  if (!departamento) return fincas;
  return fincas.filter(f => (departamentoClave(f.departamento) || '__sin_departamento__') === departamentoClave(departamento));
}

export function puntosFincas(fincas) {
  return fincas.flatMap(finca => {
    const point = coordenadasFinca(finca.latitud, finca.longitud);
    return point ? [{ ...point, id: finca.id, nombre: finca.nombre_finca || finca.nombre || 'Finca sin nombre', finca }] : [];
  });
}
