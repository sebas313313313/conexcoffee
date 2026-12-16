import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';

export const migrationSql = `
CREATE TABLE IF NOT EXISTS logistica.banco_muestras_broker (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo varchar(30) NOT NULL UNIQUE,
  broker_id uuid NOT NULL REFERENCES personas.brokers(id),
  empresa_id uuid NOT NULL REFERENCES personas.empresas_exportadoras(id),
  preoferta_id uuid NOT NULL REFERENCES cosechas.preofertas(id),
  peso_recibido_gramos integer NOT NULL CHECK (peso_recibido_gramos BETWEEN 1 AND 10000000),
  referencia_envio varchar(100) NOT NULL, empresa_courier varchar(100),
  fecha_despacho timestamptz, fecha_recepcion timestamptz NOT NULL,
  recibido_por_usuario_id uuid NOT NULL REFERENCES acceso.usuarios_sistema(id),
  observaciones text, creado_en timestamptz NOT NULL DEFAULT now(),
  CHECK (fecha_despacho IS NULL OR fecha_recepcion >= fecha_despacho)
);
CREATE UNIQUE INDEX IF NOT EXISTS banco_muestra_recepcion_unica
  ON logistica.banco_muestras_broker(broker_id,preoferta_id,lower(referencia_envio));
CREATE TABLE IF NOT EXISTS logistica.despachos_muestras_broker (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo varchar(30) NOT NULL UNIQUE,
  broker_id uuid NOT NULL REFERENCES personas.brokers(id),
  empresa_id uuid NOT NULL REFERENCES personas.empresas_exportadoras(id),
  comprador_id uuid REFERENCES personas.compradores_internacionales(id),
  nombre_destinatario varchar(150) NOT NULL, empresa_destinataria varchar(150),
  correo_destinatario varchar(150), telefono_destinatario varchar(30),
  pais_destino varchar(80) NOT NULL, ciudad_destino varchar(100) NOT NULL,
  direccion_destino varchar(400) NOT NULL,
  empresa_courier varchar(100) NOT NULL, numero_guia_rastreo varchar(100) NOT NULL,
  fecha_envio timestamptz NOT NULL, usuario_envio_id uuid NOT NULL REFERENCES acceso.usuarios_sistema(id),
  observaciones_envio text,
  estado varchar(15) NOT NULL DEFAULT 'ENVIADO' CHECK (estado IN ('ENVIADO','ENTREGADO')),
  fecha_entrega timestamptz, recibido_por varchar(150),
  entrega_registrada_en timestamptz,
  usuario_entrega_id uuid REFERENCES acceso.usuarios_sistema(id), observaciones_entrega text,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CHECK ((estado='ENVIADO' AND fecha_entrega IS NULL AND usuario_entrega_id IS NULL AND recibido_por IS NULL)
    OR (estado='ENTREGADO' AND fecha_entrega IS NOT NULL AND fecha_entrega>=fecha_envio AND usuario_entrega_id IS NOT NULL AND recibido_por IS NOT NULL AND length(trim(recibido_por))>0)),
  CHECK (COALESCE(length(trim(correo_destinatario)),0)>0 OR COALESCE(length(trim(telefono_destinatario)),0)>0)
);
ALTER TABLE logistica.despachos_muestras_broker ADD COLUMN IF NOT EXISTS entrega_registrada_en timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS despacho_muestra_guia_unica
  ON logistica.despachos_muestras_broker(broker_id,lower(empresa_courier),lower(numero_guia_rastreo));
CREATE TABLE IF NOT EXISTS logistica.despacho_muestras_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  despacho_id uuid NOT NULL REFERENCES logistica.despachos_muestras_broker(id),
  banco_id uuid NOT NULL REFERENCES logistica.banco_muestras_broker(id),
  cantidad_paquetes integer NOT NULL CHECK (cantidad_paquetes BETWEEN 1 AND 10000),
  peso_paquete_gramos integer NOT NULL CHECK (peso_paquete_gramos BETWEEN 130 AND 150),
  peso_total_gramos integer GENERATED ALWAYS AS (cantidad_paquetes*peso_paquete_gramos) STORED,
  UNIQUE (despacho_id,banco_id)
);
CREATE INDEX IF NOT EXISTS despacho_muestras_banco ON logistica.despacho_muestras_items(banco_id);
CREATE OR REPLACE FUNCTION logistica.validar_saldo_muestra_broker() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  banco logistica.banco_muestras_broker%ROWTYPE;
  envio logistica.despachos_muestras_broker%ROWTYPE;
  utilizado bigint;
BEGIN
  SELECT * INTO banco FROM logistica.banco_muestras_broker WHERE id=NEW.banco_id FOR UPDATE;
  SELECT * INTO envio FROM logistica.despachos_muestras_broker WHERE id=NEW.despacho_id;
  IF banco.id IS NULL OR envio.id IS NULL OR banco.broker_id<>envio.broker_id OR banco.empresa_id<>envio.empresa_id
    THEN RAISE EXCEPTION 'CC-0005: La muestra no pertenece al broker del envío'; END IF;
  IF envio.estado<>'ENVIADO' THEN RAISE EXCEPTION 'CC-0005: No puedes cambiar los paquetes de una entrega registrada'; END IF;
  IF envio.fecha_envio<banco.fecha_recepcion THEN RAISE EXCEPTION 'CC-0005: No puedes enviar una muestra antes de recibirla'; END IF;
  SELECT COALESCE(sum(peso_total_gramos),0) INTO utilizado FROM logistica.despacho_muestras_items
    WHERE banco_id=NEW.banco_id AND id<>NEW.id;
  IF utilizado+(NEW.cantidad_paquetes::bigint*NEW.peso_paquete_gramos)>banco.peso_recibido_gramos
    THEN RAISE EXCEPTION 'CC-0005: El envío supera el saldo de café de la muestra'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validar_saldo_muestra_broker ON logistica.despacho_muestras_items;
CREATE TRIGGER validar_saldo_muestra_broker BEFORE INSERT OR UPDATE ON logistica.despacho_muestras_items
  FOR EACH ROW EXECUTE FUNCTION logistica.validar_saldo_muestra_broker();
`;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await sequelize.transaction(transaction=>sequelize.query(migrationSql,{transaction,logging:false})); console.log('Banco a granel y despachos de muestras del broker preparados.'); }
  catch(error) { console.error('No se pudo preparar el banco:',error.original?.code || error.name); process.exitCode=1; }
  finally { await sequelize.close(); }
}
