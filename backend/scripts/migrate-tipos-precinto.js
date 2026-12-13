import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';

export async function migrateTiposPrecinto(db = sequelize) {
  // PostgreSQL exige confirmar el valor nuevo del enum antes de utilizarlo.
  await db.query("ALTER TYPE logistica.estado_precinto ADD VALUE IF NOT EXISTS 'VINCULADO_A_MUESTRA'", { logging: false });
  await db.transaction(async transaction => {
    await db.query(`ALTER TABLE logistica.inventario_precintos_qr
      ADD COLUMN IF NOT EXISTS tipo_precinto varchar(10) NOT NULL DEFAULT 'SACO'
        CHECK (tipo_precinto IN ('SACO','MUESTRA')),
      ADD COLUMN IF NOT EXISTS muestra_destino varchar(15)
        CHECK (muestra_destino IN ('LABORATORIO','COMERCIAL')),
      ADD COLUMN IF NOT EXISTS muestra_preoferta_id uuid REFERENCES cosechas.preofertas(id),
      ADD COLUMN IF NOT EXISTS inspeccion_muestra_id uuid REFERENCES cosechas.inspecciones_finca(id);
      CREATE UNIQUE INDEX IF NOT EXISTS precinto_muestra_por_destino
        ON logistica.inventario_precintos_qr(muestra_preoferta_id,muestra_destino);
      ALTER TABLE cosechas.inspecciones_finca
        ADD COLUMN IF NOT EXISTS codigo_precinto_muestra_lab varchar(50);`, { transaction, logging: false });
    await db.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='precinto_muestra_vinculo_valido'
        AND conrelid='logistica.inventario_precintos_qr'::regclass) THEN
        ALTER TABLE logistica.inventario_precintos_qr ADD CONSTRAINT precinto_muestra_vinculo_valido CHECK (
          (estado='VINCULADO_A_MUESTRA' AND tipo_precinto='MUESTRA' AND muestra_destino IS NOT NULL
            AND muestra_preoferta_id IS NOT NULL AND inspeccion_muestra_id IS NOT NULL)
          OR (estado<>'VINCULADO_A_MUESTRA' AND muestra_destino IS NULL
            AND muestra_preoferta_id IS NULL AND inspeccion_muestra_id IS NULL));
      END IF;
    END $$;`, { transaction, logging: false });
    await db.query(`CREATE OR REPLACE FUNCTION logistica.validar_tipo_precinto_saco() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE tipo varchar(10);
      BEGIN
        SELECT tipo_precinto INTO tipo FROM logistica.inventario_precintos_qr WHERE id=NEW.precinto_id FOR UPDATE;
        IF tipo IS DISTINCT FROM 'SACO' THEN RAISE EXCEPTION 'CC-0005: El precinto debe ser de tipo Saco'; END IF;
        RETURN NEW;
      END $$;
      DROP TRIGGER IF EXISTS validar_tipo_precinto_saco ON logistica.sacos_cafe;
      DROP TRIGGER IF EXISTS a_validar_tipo_precinto_saco ON logistica.sacos_cafe;
      CREATE TRIGGER a_validar_tipo_precinto_saco BEFORE INSERT OR UPDATE OF precinto_id ON logistica.sacos_cafe
        FOR EACH ROW EXECUTE FUNCTION logistica.validar_tipo_precinto_saco();`, { transaction, logging: false });
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await migrateTiposPrecinto(); console.log('Tipos de precinto y muestras duales preparados. Los precintos anteriores conservan el tipo SACO.'); }
  catch (error) { console.error('No se pudo preparar los precintos:', error.original?.code || error.name); process.exitCode = 1; }
  finally { await sequelize.close(); }
}
