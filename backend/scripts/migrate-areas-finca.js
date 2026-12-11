import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';

// Nulos para fincas históricas: no se inventa la distribución del terreno.
export const migrationSql = `ALTER TABLE agronomia.fincas
  ADD COLUMN IF NOT EXISTS area_cafe_hectareas NUMERIC(6,2) CHECK(area_cafe_hectareas>=0),
  ADD COLUMN IF NOT EXISTS area_otros_cultivos_hectareas NUMERIC(6,2) CHECK(area_otros_cultivos_hectareas>=0);`;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await sequelize.query(migrationSql, { logging: false }); console.log('Áreas de café y otros cultivos preparadas.'); }
  catch (error) { console.error('No se pudo preparar las áreas:', error.original?.code || error.name); process.exitCode=1; }
  finally { await sequelize.close(); }
}
