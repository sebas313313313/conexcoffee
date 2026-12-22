import { sequelize } from '../config/database.js';

try {
  await sequelize.transaction(async transaction => {
    await sequelize.query(`CREATE TABLE IF NOT EXISTS logistica.migraciones_qr (
      version varchar(80) PRIMARY KEY, fecha timestamptz NOT NULL DEFAULT now());
      LOCK TABLE logistica.migraciones_qr IN EXCLUSIVE MODE;`, { transaction });
    const [done] = await sequelize.query("SELECT version FROM logistica.migraciones_qr WHERE version='qr_preoferta_v1'", { transaction });
    if (done.length) return;
    // Retira los QR antiguos sin borrar sacos, inspecciones ni envíos.
    await sequelize.query(`ALTER TABLE logistica.inventario_precintos_qr DROP CONSTRAINT IF EXISTS precinto_muestra_vinculo_valido;
      ALTER TABLE logistica.inventario_precintos_qr ADD CONSTRAINT precinto_muestra_vinculo_valido CHECK (
        estado='DANADO_ANULADO'
        OR (estado='VINCULADO_A_MUESTRA' AND tipo_precinto='MUESTRA' AND muestra_destino IS NOT NULL AND muestra_preoferta_id IS NOT NULL)
        OR (estado<>'VINCULADO_A_MUESTRA' AND muestra_destino IS NULL AND muestra_preoferta_id IS NULL AND inspeccion_muestra_id IS NULL));
      UPDATE logistica.inventario_precintos_qr SET estado='DANADO_ANULADO',
        motivo_anulacion='Retirado al migrar a QR vinculados por preoferta'
        WHERE codigo_lote_fabricacion NOT LIKE 'PRE-%';
      INSERT INTO logistica.migraciones_qr(version) VALUES ('qr_preoferta_v1');`, { transaction });
  });
  console.log('QR anteriores retirados; generación por preoferta preparada.');
} catch (error) {
  console.error('Migración QR pendiente:', error.original?.code || error.name);
  process.exitCode = 1;
} finally { await sequelize.close(); }
