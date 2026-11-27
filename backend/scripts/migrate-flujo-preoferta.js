import { sequelize } from '../config/database.js';
try {
  const sql = `BEGIN;
    ALTER TABLE cosechas.preofertas
      ADD COLUMN IF NOT EXISTS laboratorio_asignado_id UUID REFERENCES personas.laboratorios(id) ON DELETE RESTRICT,
      ADD COLUMN IF NOT EXISTS motivo_decision TEXT,
      ADD COLUMN IF NOT EXISTS fecha_decision TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS idx_preoferta_laboratorio_asignado ON cosechas.preofertas(laboratorio_asignado_id);
    ALTER TABLE calidad.hojas_catacion_cva ADD COLUMN IF NOT EXISTS detalle_evaluacion JSONB;
    COMMIT;`;
  await sequelize.query(sql, { logging: false });
  console.log('Migración del flujo de laboratorio y decisión de preoferta aplicada.');
} catch (error) {
  console.error('No se pudo aplicar la migración:', error.original?.code || error.name);
  process.exitCode = 1;
} finally { await sequelize.close(); }
