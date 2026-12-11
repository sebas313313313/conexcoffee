import { readFileSync } from 'node:fs';

// Catálogo de referencia DIVIPOLA; fuente y fecha documentadas junto al archivo.
export const ubicacionesColombia = JSON.parse(readFileSync(new URL('./ubicaciones-colombia.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
