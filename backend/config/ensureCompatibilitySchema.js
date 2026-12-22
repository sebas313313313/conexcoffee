import { sequelize } from './database.js';
import { migrateTiposPrecinto } from '../scripts/migrate-tipos-precinto.js';

// Migraciones acotadas y aditivas de campos incorporados a formularios recientes.
// No se usa sync({alter:true}), no se borran registros y no se anulan QR.
export const compatibilityColumns = [
  ['agronomia.fincas', `ADD COLUMN IF NOT EXISTS certificacion_pdf_nombre VARCHAR(200),
    ADD COLUMN IF NOT EXISTS certificacion_pdf_bytes BYTEA,
    ADD COLUMN IF NOT EXISTS area_cafe_hectareas NUMERIC(6,2) CHECK (area_cafe_hectareas>=0),
    ADD COLUMN IF NOT EXISTS area_otros_cultivos_hectareas NUMERIC(6,2) CHECK (area_otros_cultivos_hectareas>=0),
    ADD COLUMN IF NOT EXISTS imagenes JSONB NOT NULL DEFAULT '[]'::jsonb`],
  ['agronomia.lotes_cultivo', `ADD COLUMN IF NOT EXISTS tipo_manejo VARCHAR(25) CHECK (tipo_manejo IN ('ORGANICO','CONVENCIONAL')),
    ADD COLUMN IF NOT EXISTS tipo_secado VARCHAR(35) CHECK (tipo_secado IN ('MECANICO_DINAMICO','MECANICO_ESTATICO','MECANICO_DESHUMIDIFICACION','SOLAR'))`],
  ['cosechas.preofertas', `ADD COLUMN IF NOT EXISTS descripcion_proceso VARCHAR(500),
    ADD COLUMN IF NOT EXISTS cantidad_cargas NUMERIC(8,2)`],
  ['cosechas.inspecciones_finca', `ADD COLUMN IF NOT EXISTS humedad_relativa_ambiente NUMERIC(4,1) CHECK (humedad_relativa_ambiente BETWEEN 0 AND 100)`],
  ['cosechas.ofertas_productores_externos', `ADD COLUMN IF NOT EXISTS precio_carga_cop NUMERIC(14,2) CHECK (precio_carga_cop>0)`],
];

export async function ensureCompatibilitySchema(db = sequelize) {
  const exists = async table => {
    const [rows] = await db.query('SELECT to_regclass(:table) IS NOT NULL AS existe', { replacements: { table }, logging: false });
    return rows[0]?.existe === true;
  };
  const tables = new Set();
  for (const [table] of compatibilityColumns) if (await exists(table)) tables.add(table);
  await db.transaction(async transaction => {
    await db.query('SELECT pg_advisory_xact_lock(202612, 1)', { transaction, logging: false });
    for (const [table, columns] of compatibilityColumns) {
      // table/columns provienen exclusivamente de la lista fija anterior.
      if (tables.has(table)) await db.query(`ALTER TABLE ${table} ${columns}`, { transaction, logging: false });
    }
    if (tables.has('cosechas.preofertas')) await db.query(`CREATE TABLE IF NOT EXISTS cosechas.preoferta_analisis_adjuntos (
      preoferta_id UUID NOT NULL REFERENCES cosechas.preofertas(id) ON DELETE CASCADE,
      tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('fisico','sensorial')),
      nombre VARCHAR(200) NOT NULL, contenido_tipo VARCHAR(20) NOT NULL
        CHECK (contenido_tipo IN ('application/pdf','image/jpeg','image/png')),
      contenido BYTEA NOT NULL CHECK (octet_length(contenido) BETWEEN 1 AND 3145728),
      PRIMARY KEY(preoferta_id,tipo));`, { transaction, logging: false });
  });
  if (await exists('logistica.inventario_precintos_qr') && tables.has('cosechas.inspecciones_finca')) {
    await migrateTiposPrecinto(db);
    await db.transaction(async transaction => {
      await db.query(`ALTER TABLE logistica.inventario_precintos_qr DROP CONSTRAINT IF EXISTS precinto_muestra_vinculo_valido;
        ALTER TABLE logistica.inventario_precintos_qr ADD CONSTRAINT precinto_muestra_vinculo_valido CHECK (
          estado='DANADO_ANULADO'
          OR (estado='VINCULADO_A_MUESTRA' AND tipo_precinto='MUESTRA' AND muestra_destino IS NOT NULL AND muestra_preoferta_id IS NOT NULL)
          OR (estado<>'VINCULADO_A_MUESTRA' AND muestra_destino IS NULL AND muestra_preoferta_id IS NULL AND inspeccion_muestra_id IS NULL));`,
      { transaction, logging: false });
    });
  }
  return { base: db.getDatabaseName(), tablasPreparadas: [...tables] };
}
