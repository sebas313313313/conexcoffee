import { sequelize } from '../config/database.js';

try {
  await sequelize.query(`ALTER TABLE agronomia.lotes_cultivo
    ADD COLUMN IF NOT EXISTS tipo_manejo VARCHAR(25) CHECK (tipo_manejo IN ('ORGANICO', 'CONVENCIONAL')),
    ADD COLUMN IF NOT EXISTS tipo_secado VARCHAR(35) CHECK (tipo_secado IN (
      'MECANICO_DINAMICO', 'MECANICO_ESTATICO', 'MECANICO_DESHUMIDIFICACION', 'SOLAR'
    ));`, { logging: false });
  console.log('Manejo agronómico y tipo de secado habilitados en los lotes.');
} catch (error) {
  console.error('No se pudo actualizar los lotes:', error.original?.code || error.name);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
