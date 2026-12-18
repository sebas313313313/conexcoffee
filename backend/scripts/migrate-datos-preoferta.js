import { sequelize } from '../config/database.js';

try {
  await sequelize.transaction({ logging: false }, (transaction) => sequelize.query(`
    ALTER TABLE cosechas.ofertas_productores_externos
      ADD COLUMN IF NOT EXISTS precio_carga_cop NUMERIC(14, 2) CHECK (precio_carga_cop > 0);

    ALTER TABLE cosechas.preofertas ADD COLUMN IF NOT EXISTS descripcion_proceso VARCHAR(500);

    CREATE TABLE IF NOT EXISTS cosechas.preoferta_analisis_adjuntos (
      preoferta_id UUID NOT NULL REFERENCES cosechas.preofertas(id) ON DELETE CASCADE,
      tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('fisico', 'sensorial')),
      nombre VARCHAR(200) NOT NULL,
      contenido_tipo VARCHAR(20) NOT NULL CHECK (contenido_tipo IN ('application/pdf', 'image/jpeg', 'image/png')),
      contenido BYTEA NOT NULL CHECK (octet_length(contenido) BETWEEN 1 AND 3145728),
      PRIMARY KEY (preoferta_id, tipo)
    );
  `, { transaction, logging: false }));
  console.log('Precio por carga y adjuntos de análisis habilitados para las preofertas.');
} catch (error) {
  console.error('No se pudo preparar la base de datos para las preofertas:', error.original?.code || error.name);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
