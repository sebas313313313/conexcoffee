import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';
import { migrationSql as bancoSql } from './migrate-banco-muestras-broker.js';

export const migrationSql=`
CREATE TABLE IF NOT EXISTS logistica.envios_granel_broker (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),codigo varchar(30) NOT NULL UNIQUE,
  precinto_id uuid NOT NULL UNIQUE REFERENCES logistica.inventario_precintos_qr(id),
  preoferta_id uuid NOT NULL REFERENCES cosechas.preofertas(id),
  empresa_id uuid NOT NULL REFERENCES personas.empresas_exportadoras(id),
  broker_id uuid NOT NULL REFERENCES personas.brokers(id),
  peso_gramos integer NOT NULL CHECK(peso_gramos>0),
  empresa_courier varchar(100) NOT NULL,numero_guia_rastreo varchar(100) NOT NULL,
  fecha_despacho timestamptz NOT NULL,creado_por_usuario_id uuid NOT NULL REFERENCES acceso.usuarios_sistema(id),
  creado_en timestamptz NOT NULL DEFAULT now(),recibido_en timestamptz,
  recibido_por_usuario_id uuid REFERENCES acceso.usuarios_sistema(id),
  CHECK((recibido_en IS NULL AND recibido_por_usuario_id IS NULL)
    OR (recibido_en IS NOT NULL AND recibido_por_usuario_id IS NOT NULL AND recibido_en>=fecha_despacho))
);
ALTER TABLE logistica.banco_muestras_broker
  ADD COLUMN IF NOT EXISTS precinto_origen_id uuid REFERENCES logistica.inventario_precintos_qr(id),
  ADD COLUMN IF NOT EXISTS envio_origen_id uuid REFERENCES logistica.envios_granel_broker(id);
CREATE UNIQUE INDEX IF NOT EXISTS banco_muestra_precinto_unico ON logistica.banco_muestras_broker(precinto_origen_id);
CREATE UNIQUE INDEX IF NOT EXISTS banco_muestra_envio_origen_unico ON logistica.banco_muestras_broker(envio_origen_id);
CREATE OR REPLACE FUNCTION logistica.validar_recepcion_qr_broker() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE origen logistica.envios_granel_broker%ROWTYPE;
BEGIN
  SELECT * INTO origen FROM logistica.envios_granel_broker WHERE id=NEW.envio_origen_id FOR UPDATE;
  IF origen.id IS NULL OR NEW.precinto_origen_id IS DISTINCT FROM origen.precinto_id
    OR NEW.broker_id<>origen.broker_id OR NEW.empresa_id<>origen.empresa_id
    OR NEW.preoferta_id<>origen.preoferta_id OR NEW.peso_recibido_gramos<>origen.peso_gramos
    THEN RAISE EXCEPTION 'CC-0005: La recepción requiere el QR del envío autorizado'; END IF;
  IF origen.recibido_en IS NOT NULL THEN RAISE EXCEPTION 'CC-0005: Este QR ya fue recibido'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validar_recepcion_qr_broker ON logistica.banco_muestras_broker;
CREATE TRIGGER validar_recepcion_qr_broker BEFORE INSERT ON logistica.banco_muestras_broker
  FOR EACH ROW EXECUTE FUNCTION logistica.validar_recepcion_qr_broker();
`;
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {await sequelize.transaction(transaction=>sequelize.query(bancoSql+ migrationSql,{transaction,logging:false}));console.log('Recepción por QR preparada; recepciones anteriores conservadas.');}
  catch(error){console.error('No se pudo preparar la recepción QR:',error.original?.code || error.name);process.exitCode=1;}
  finally{await sequelize.close();}
}
