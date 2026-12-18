import { sequelize } from '../config/database.js';

try {
  await sequelize.query(`ALTER TABLE cosechas.inspecciones_finca
    ADD COLUMN IF NOT EXISTS humedad_relativa_ambiente NUMERIC(4, 1)
    CHECK (humedad_relativa_ambiente BETWEEN 0 AND 100);`, { logging: false });
  console.log('Humedad ambiente habilitada para la inspección técnica.');
} catch (error) {
  console.error('No se pudo habilitar la humedad ambiente:', error.original?.code || error.name);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
