import { sequelize } from '../config/database.js';

try {
  const sql = `BEGIN;
    ALTER TABLE cosechas.preofertas
      ADD COLUMN IF NOT EXISTS asistente_tecnico_id UUID
      REFERENCES personas.asistentes_tecnicos(id) ON DELETE RESTRICT;
    CREATE INDEX IF NOT EXISTS idx_preofertas_asistente_tecnico
      ON cosechas.preofertas(asistente_tecnico_id);
    COMMIT;`;
  await sequelize.query(sql, { logging: false });
  console.log('Migración de asignación de preofertas a AT aplicada correctamente.');
} catch (error) {
  console.error('No se pudo aplicar la migración:', error.original?.code || error.name);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
