import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';
export const migrationSql = `ALTER TABLE cosechas.ofertas_publicadas
  ADD COLUMN IF NOT EXISTS precio_kg_cop NUMERIC(14,2) CHECK(precio_kg_cop>0),
  ADD COLUMN IF NOT EXISTS trm_cop NUMERIC(12,4) CHECK(trm_cop>0),
  ADD COLUMN IF NOT EXISTS fecha_trm DATE,
  ADD COLUMN IF NOT EXISTS empaque_kg INTEGER CHECK(empaque_kg IN (25,35,70)),
  ADD COLUMN IF NOT EXISTS instrucciones_empaque TEXT CHECK(char_length(instrucciones_empaque)<=300),
  ADD COLUMN IF NOT EXISTS cantidad_kg_configurada NUMERIC(12,2) CHECK(cantidad_kg_configurada>0);`;
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try { await sequelize.query(migrationSql,{logging:false}); console.log('Configuración comercial de publicación preparada; ofertas históricas conservadas.'); }
  catch(error){console.error('No se pudo preparar la configuración:',error.original?.code||error.name);process.exitCode=1;}
  finally{await sequelize.close();}
}
