import { sequelize } from '../config/database.js';
import { ensureCompatibilitySchema } from '../config/ensureCompatibilitySchema.js';

try {
  const result = await ensureCompatibilitySchema();
  console.log(`Compatibilidad preparada en ${process.env.DB_HOST || 'localhost'} / ${result.base}. No se eliminaron registros ni se anularon QR.`);
} catch (error) {
  console.error('No se pudo preparar el esquema de compatibilidad:', error.original?.code || error.message);
  process.exitCode = 1;
} finally { await sequelize.close(); }
