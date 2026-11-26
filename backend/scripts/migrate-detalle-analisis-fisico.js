import { sequelize } from '../config/database.js';
try {
  const sql = `ALTER TABLE calidad.evaluaciones_fisicas
    ADD COLUMN IF NOT EXISTS detalle_analisis_fisico JSONB;`;
  await sequelize.query(sql, { logging: false });
  console.log('Persistencia del detalle de análisis físico preparada.');
} catch (error) {
  console.error('No se pudo aplicar la migración:', error.original?.code || error.name);
  process.exitCode = 1;
} finally { await sequelize.close(); }
