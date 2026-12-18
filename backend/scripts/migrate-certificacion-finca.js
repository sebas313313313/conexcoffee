import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';

export const migrationSql = `ALTER TABLE agronomia.fincas
  ADD COLUMN IF NOT EXISTS certificacion_pdf_nombre VARCHAR(200),
  ADD COLUMN IF NOT EXISTS certificacion_pdf_bytes BYTEA;`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await sequelize.query(migrationSql, { logging: false });
    console.log('Certificación PDF de fincas habilitada.');
  } catch (error) {
    console.error('No se pudo habilitar la certificación PDF de fincas:', error.original?.code || error.name);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}
