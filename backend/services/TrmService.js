import { DomainError } from '../utils/DomainError.js';
import { ERROR_CATALOG } from '../utils/errorCatalog.js';

const calendar = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Bogota' });
export class TrmService {
  constructor(fetcher = fetch, now = () => new Date()) { this.fetcher = fetcher; this.now = now; }
  async current() {
    const date = calendar.format(this.now());
    if (this.cache?.fecha === date && this.cacheUntil > this.now().getTime()) return this.cache;
    if (this.pending) return this.pending;
    this.pending = this.load(date).finally(() => { this.pending = null; });
    return this.pending;
  }
  async load(date) {
    try {
      const url = new URL('https://www.datos.gov.co/resource/32sa-8pi3.json');
      url.search = new URLSearchParams({ $where: `vigenciadesde <= '${date}T23:59:59' AND vigenciahasta >= '${date}T00:00:00'`, $order: 'vigenciadesde DESC', $limit: '1' }).toString();
      const response = await this.fetcher(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('TRM no disponible');
      const rows = await response.json(), row = Array.isArray(rows) ? rows[0] : null;
      const rate = Number(row?.valor);
      if (!(rate > 0 && rate < 1000000) || row?.unidad !== 'COP'
        || !(row.vigenciadesde?.slice(0,10) <= date && date <= row.vigenciahasta?.slice(0,10))) throw new Error('TRM sin vigencia');
      this.cache = { tasa: rate, fecha: date };
      this.cacheUntil = this.now().getTime() + 10 * 60 * 1000;
      return this.cache;
    } catch {
      throw new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, 'No se pudo consultar la TRM vigente. Reintenta antes de publicar la oferta.', null, 503);
    }
  }
}
export default new TrmService();
