import { sequelize } from '../config/database.js';

export const migrationSql = `ALTER TABLE cosechas.ofertas_productores_externos
  ADD COLUMN IF NOT EXISTS imagenes_almacenamiento JSONB NOT NULL DEFAULT '[]'::jsonb;
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='cosechas.ofertas_productores_externos'::regclass
    AND conname='ofertas_externas_imagenes_almacenamiento_validas') THEN
    ALTER TABLE cosechas.ofertas_productores_externos ADD CONSTRAINT ofertas_externas_imagenes_almacenamiento_validas
      CHECK (CASE WHEN jsonb_typeof(imagenes_almacenamiento)='array' THEN jsonb_array_length(imagenes_almacenamiento) IN (0,3) ELSE false END);
  END IF;
END $$;`;

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  try {
    await sequelize.query(migrationSql, { logging: false });
    console.log('Columna de imágenes de almacenamiento preparada. Las ofertas históricas se conservan.');
  } catch (error) { console.error('No se pudo preparar la columna de imágenes:', error.original?.code || error.name); process.exitCode = 1; }
  finally { await sequelize.close(); }
}
