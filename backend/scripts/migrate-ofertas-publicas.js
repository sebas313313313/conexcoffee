import { sequelize } from '../config/database.js';

try {
  // El valor del enum debe confirmarse antes de utilizarlo en otra transacción.
  const [types] = await sequelize.query(`SELECT quote_ident(n.nspname)||'.'||quote_ident(t.typname) AS qualified
    FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid JOIN pg_namespace n ON n.oid=t.typnamespace
    WHERE a.attrelid='cosechas.preofertas'::regclass AND a.attname='estado' AND t.typtype='e'`, { logging: false });
  if (!types[0]) throw new Error('No se encontró el enum de estado de preofertas');
  await sequelize.query(`ALTER TYPE ${types[0].qualified} ADD VALUE IF NOT EXISTS 'OFERTA_PUBLICADA'`, { logging: false });
  await sequelize.transaction(async transaction => {
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS cosechas.ofertas_publicadas (
        preoferta_id UUID PRIMARY KEY REFERENCES cosechas.preofertas(id) ON DELETE RESTRICT,
        precio_kg_usd NUMERIC(6,2) NOT NULL CHECK (precio_kg_usd > 0),
        fecha_publicacion TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE finanzas.pedidos_internacionales ALTER COLUMN contenedor_id DROP NOT NULL;
      ALTER TABLE finanzas.pedidos_internacionales ADD COLUMN IF NOT EXISTS pais_destino VARCHAR(60);
      ALTER TABLE finanzas.pedidos_internacionales ADD COLUMN IF NOT EXISTS puerto_destino VARCHAR(50);
      CREATE INDEX IF NOT EXISTS idx_compras_oferta_publicada ON finanzas.pedidos_internacionales(preoferta_id);
      CREATE TABLE IF NOT EXISTS logistica.contenedor_pedidos (
        pedido_id UUID PRIMARY KEY REFERENCES finanzas.pedidos_internacionales(id) ON DELETE RESTRICT,
        preoferta_id UUID NOT NULL REFERENCES cosechas.preofertas(id) ON DELETE RESTRICT,
        contenedor_id UUID NOT NULL REFERENCES logistica.contenedores_virtuales(id) ON DELETE RESTRICT,
        trilla_id UUID NOT NULL REFERENCES cosechas.trillas(id) ON DELETE RESTRICT,
        peso_kg NUMERIC(12,2) NOT NULL CHECK(peso_kg>0),
        empaque_kg INTEGER NOT NULL CHECK(empaque_kg IN (25,35,70)),
        fecha_asignacion TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `, { transaction, logging: false });
  });
  console.log('Publicación de ofertas y compra previa a la asignación de contenedor preparadas.');
} catch (error) {
  console.error('Falló la migración de ofertas:', error.original?.code || error.name, error.message);
  process.exitCode = 1;
} finally { await sequelize.close(); }
