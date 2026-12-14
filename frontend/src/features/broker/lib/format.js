export const number = value => value == null || value === '' || !Number.isFinite(Number(value)) ? 'Sin registrar'
  : new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(Number(value));
export const usd = value => value == null || value === '' || !Number.isFinite(Number(value)) ? 'Sin registrar'
  : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'USD', currencyDisplay: 'code' }).format(Number(value));
export const cop = value => value == null || value === '' || !Number.isFinite(Number(value)) ? 'Sin registrar'
  : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' }).format(Number(value));
export const date = value => {
  const temporal = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value;
  return !value || Number.isNaN(new Date(temporal).getTime()) ? 'Sin registrar'
    : new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'America/Bogota' }).format(new Date(temporal));
};
export const stateLabel = value => value ? value.replaceAll('_',' ').toLowerCase() : 'Sin registrar';
