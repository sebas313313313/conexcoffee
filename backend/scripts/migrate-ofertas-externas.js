import { sequelize } from '../config/database.js';

const sql = `
CREATE TABLE IF NOT EXISTS personas.productores_externos (
  id UUID PRIMARY KEY,
  correo_electronico VARCHAR(150) NOT NULL UNIQUE,
  nombres VARCHAR(100) NOT NULL,
  apellidos VARCHAR(100) NOT NULL,
  telefono_movil VARCHAR(20) NOT NULL,
  departamento VARCHAR(50) NOT NULL,
  municipio VARCHAR(50) NOT NULL,
  caficultor_id UUID REFERENCES personas.caficultores(id) ON DELETE SET NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cosechas.ofertas_productores_externos (
  id UUID PRIMARY KEY,
  productor_externo_id UUID NOT NULL REFERENCES personas.productores_externos(id) ON DELETE CASCADE,
  empresa_id UUID REFERENCES personas.empresas_exportadoras(id) ON DELETE SET NULL,
  variedad VARCHAR(100) NOT NULL,
  origen_departamento VARCHAR(50) NOT NULL,
  origen_municipio VARCHAR(50) NOT NULL,
  proceso VARCHAR(30) NOT NULL,
  cantidad_sacos INTEGER NOT NULL CHECK (cantidad_sacos >= 1),
  peso_total_kg NUMERIC(10, 2) NOT NULL CHECK (peso_total_kg > 0),
  precio_kg_cop NUMERIC(14, 2) NOT NULL CHECK (precio_kg_cop > 0),
  contacto_declarado JSONB NOT NULL DEFAULT '{}'::jsonb,
  condiciones_version VARCHAR(20) NOT NULL,
  confirmacion_hash VARCHAR(64) UNIQUE,
  confirmacion_vence_en TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  publicada_en TIMESTAMPTZ,
  vence_en TIMESTAMPTZ,
  invitacion_hash VARCHAR(64) UNIQUE,
  invitacion_vence_en TIMESTAMPTZ,
  vinculada_en TIMESTAMPTZ,
  vencimiento_notificado_en TIMESTAMPTZ,
  creada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ofertas_externas_productor
  ON cosechas.ofertas_productores_externos (productor_externo_id);

CREATE INDEX IF NOT EXISTS idx_ofertas_externas_empresa
  ON cosechas.ofertas_productores_externos (empresa_id);

CREATE INDEX IF NOT EXISTS idx_ofertas_externas_vigencia
  ON cosechas.ofertas_productores_externos (vence_en)
  WHERE vinculada_en IS NULL AND vencimiento_notificado_en IS NULL;
`;

try {
  // Sequelize gestiona el rollback si alguna sentencia de la migración falla.
  await sequelize.transaction({ logging: false }, (transaction) =>
    sequelize.query(sql, { transaction, logging: false })
  );
  console.log('Migración de ofertas de productores externos aplicada.');
} catch (error) {
  console.error('No se pudo aplicar la migración:', error.original?.message || error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
