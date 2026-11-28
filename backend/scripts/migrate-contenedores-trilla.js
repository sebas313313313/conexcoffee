import { sequelize } from '../config/database.js';

export const migrationSql = `
CREATE TABLE IF NOT EXISTS cosechas.trillas (
  id UUID PRIMARY KEY,
  preoferta_id UUID NOT NULL UNIQUE REFERENCES cosechas.preofertas(id) ON DELETE RESTRICT,
  empresa_id UUID NOT NULL REFERENCES personas.empresas_exportadoras(id) ON DELETE RESTRICT,
  laboratorio_id UUID NOT NULL REFERENCES personas.laboratorios(id) ON DELETE RESTRICT,
  peso_recibido_kg NUMERIC(12,2) NOT NULL CHECK (peso_recibido_kg > 0),
  fecha_recepcion TIMESTAMPTZ NOT NULL DEFAULT now(),
  observaciones_recepcion TEXT,
  estado VARCHAR(24) NOT NULL DEFAULT 'en_evaluacion' CHECK (estado IN ('en_evaluacion','en_trilla','consolidado')),
  evaluacion_id UUID REFERENCES calidad.evaluaciones_fisicas(id) ON DELETE RESTRICT,
  malla INTEGER CHECK (malla BETWEEN 1 AND 100),
  norma VARCHAR(120), empaque_kg INTEGER CHECK (empaque_kg IN (25,35,70)),
  excelso_kg NUMERIC(12,2), pasillas_kg NUMERIC(12,2),
  observaciones TEXT, fecha_consolidacion TIMESTAMPTZ,
  fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (excelso_kg IS NULL OR excelso_kg > 0),
  CHECK (pasillas_kg IS NULL OR pasillas_kg >= 0),
  CHECK (COALESCE(excelso_kg,0) + COALESCE(pasillas_kg,0) <= peso_recibido_kg)
);
ALTER TABLE calidad.evaluaciones_fisicas ADD COLUMN IF NOT EXISTS trilla_id UUID REFERENCES cosechas.trillas(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_evaluaciones_trilla ON calidad.evaluaciones_fisicas(trilla_id);
ALTER TABLE logistica.contenedores_virtuales
  ADD COLUMN IF NOT EXISTS publicado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kilos_carga NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (kilos_carga >= 0);
CREATE TABLE IF NOT EXISTS logistica.contenedor_ofertas (
  preoferta_id UUID PRIMARY KEY REFERENCES cosechas.preofertas(id) ON DELETE RESTRICT,
  contenedor_id UUID NOT NULL REFERENCES logistica.contenedores_virtuales(id) ON DELETE RESTRICT,
  trilla_id UUID NOT NULL UNIQUE REFERENCES cosechas.trillas(id) ON DELETE RESTRICT,
  peso_kg NUMERIC(12,2) NOT NULL CHECK (peso_kg > 0),
  empaque_kg INTEGER NOT NULL CHECK (empaque_kg IN (25,35,70)),
  fecha_asignacion TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contenedor_ofertas_contenedor ON logistica.contenedor_ofertas(contenedor_id);
`;

try {
  await sequelize.transaction(async (transaction) => sequelize.query(migrationSql, { transaction, logging: false }));
  console.log('Persistencia de trilla y carga de contenedores preparada.');
} catch (error) {
  console.error('Falló la migración:', error.original?.code || error.name);
  process.exitCode = 1;
} finally { await sequelize.close(); }
