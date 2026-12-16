import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';

export const migrationSql = `CREATE TABLE IF NOT EXISTS acceso.suscripciones_web_push (
 endpoint TEXT PRIMARY KEY, usuario_id UUID NOT NULL REFERENCES acceso.usuarios_sistema(id) ON DELETE CASCADE,
 p256dh TEXT NOT NULL, auth TEXT NOT NULL, fecha_registro TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS suscripciones_web_push_usuario_idx ON acceso.suscripciones_web_push(usuario_id);
CREATE TABLE IF NOT EXISTS acceso.cola_web_push (
 id UUID PRIMARY KEY, evento TEXT NOT NULL, endpoint TEXT NOT NULL REFERENCES acceso.suscripciones_web_push(endpoint) ON DELETE CASCADE,
 usuario_id UUID NOT NULL REFERENCES acceso.usuarios_sistema(id) ON DELETE CASCADE, payload JSONB NOT NULL,
 intentos INTEGER NOT NULL DEFAULT 0, proximo_intento TIMESTAMPTZ NOT NULL DEFAULT now(),
 fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now(), enviado_en TIMESTAMPTZ, agotado BOOLEAN NOT NULL DEFAULT false,
 UNIQUE(evento,endpoint)
);
CREATE INDEX IF NOT EXISTS cola_web_push_pendiente_idx ON acceso.cola_web_push(proximo_intento)
 WHERE enviado_en IS NULL AND agotado=false;`;
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 try {await sequelize.transaction(async transaction=>{await sequelize.query(migrationSql,{transaction,logging:false});});console.log('Suscripciones y cola Web Push preparadas.');}
 catch(error){console.error('No se pudo preparar Web Push:',error.original?.code||error.name);process.exitCode=1;}
 finally{await sequelize.close();}
}
