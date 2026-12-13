import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';
export const migrationSql = `ALTER TABLE agronomia.fincas ADD COLUMN IF NOT EXISTS imagenes JSONB NOT NULL DEFAULT '[]'::jsonb;
UPDATE agronomia.fincas SET imagenes=jsonb_build_array(foto_portada_url)
WHERE imagenes='[]'::jsonb AND foto_portada_url IS NOT NULL AND foto_portada_url<>'';`;
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { await sequelize.transaction(async transaction=>{await sequelize.query(migrationSql,{transaction,logging:false});});console.log('Galería de fincas preparada; portadas anteriores conservadas.'); }
  catch(error){console.error('No se pudo preparar la galería:',error.original?.code||error.name);process.exitCode=1;}
  finally {await sequelize.close();}
}
