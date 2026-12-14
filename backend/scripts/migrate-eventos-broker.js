import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';

export const migrationSql = `
CREATE TABLE IF NOT EXISTS comunicacion.eventos_broker (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  broker_id uuid NOT NULL REFERENCES personas.brokers(id),
  empresa_id uuid NOT NULL REFERENCES personas.empresas_exportadoras(id),
  tipo text NOT NULL CHECK (tipo IN ('EVENTO','MESA_CATACION')),
  titulo varchar(150) NOT NULL CHECK (length(trim(titulo))>0),
  descripcion varchar(3000),
  lugar varchar(150) NOT NULL,
  direccion varchar(400) NOT NULL,
  ciudad varchar(100) NOT NULL,
  pais varchar(80) NOT NULL,
  fecha_inicio timestamptz NOT NULL,
  fecha_fin timestamptz NOT NULL CHECK (fecha_fin>fecha_inicio),
  cupo integer CHECK (cupo BETWEEN 1 AND 10000),
  estado text NOT NULL DEFAULT 'PROGRAMADO' CHECK (estado IN ('PROGRAMADO','FINALIZADO','CANCELADO')),
  creado_por uuid NOT NULL REFERENCES acceso.usuarios_sistema(id),
  creado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  cerrado_por uuid REFERENCES acceso.usuarios_sistema(id),
  cerrado_en timestamptz,
  CHECK ((estado='PROGRAMADO' AND cerrado_por IS NULL AND cerrado_en IS NULL)
    OR (estado<>'PROGRAMADO' AND cerrado_por IS NOT NULL AND cerrado_en IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS eventos_broker_agenda ON comunicacion.eventos_broker(broker_id,empresa_id,fecha_inicio);
CREATE TABLE IF NOT EXISTS comunicacion.asistentes_eventos_broker (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id uuid NOT NULL REFERENCES comunicacion.eventos_broker(id),
  nombre varchar(150) NOT NULL CHECK (length(trim(nombre))>0),
  empresa varchar(150),
  correo varchar(150),
  telefono varchar(30),
  observaciones varchar(2000),
  estado text NOT NULL DEFAULT 'INSCRITO' CHECK (estado IN ('INSCRITO','ASISTIO','NO_ASISTIO','RETIRADO')),
  registrado_por uuid NOT NULL REFERENCES acceso.usuarios_sistema(id),
  registrado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  actualizado_por uuid REFERENCES acceso.usuarios_sistema(id),
  actualizado_en timestamptz,
  CHECK (NULLIF(trim(correo),'') IS NOT NULL OR NULLIF(trim(telefono),'') IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS asistentes_evento_correo_unico ON comunicacion.asistentes_eventos_broker(evento_id,lower(correo))
  WHERE NULLIF(trim(correo),'') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS asistentes_evento_telefono_unico ON comunicacion.asistentes_eventos_broker(evento_id,regexp_replace(telefono,'[^0-9]','','g'))
  WHERE NULLIF(trim(telefono),'') IS NOT NULL;
CREATE INDEX IF NOT EXISTS asistentes_evento_listado ON comunicacion.asistentes_eventos_broker(evento_id,registrado_en);
`;
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {await sequelize.transaction(transaction=>sequelize.query(migrationSql,{transaction,logging:false}));console.log('Tablas de eventos y asistentes del broker preparadas.');}
  catch(error){console.error('No se pudieron preparar los eventos:',error.original?.code || error.name);process.exitCode=1;}
  finally{await sequelize.close();}
}
