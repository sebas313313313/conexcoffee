import { pathToFileURL } from 'node:url';
import { sequelize } from '../config/database.js';

export const migrationSql = `
CREATE TABLE IF NOT EXISTS logistica.entregas_pedidos_broker (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id uuid NOT NULL UNIQUE REFERENCES finanzas.pedidos_internacionales(id),
  broker_id uuid NOT NULL REFERENCES personas.brokers(id),
  empresa_id uuid NOT NULL REFERENCES personas.empresas_exportadoras(id),
  estado text NOT NULL DEFAULT 'ENVIADO' CHECK (estado IN ('ENVIADO','ENTREGADO')),
  empresa_courier varchar(100) NOT NULL,
  numero_guia_rastreo varchar(100) NOT NULL,
  destinatario varchar(150) NOT NULL,
  direccion_entrega varchar(400) NOT NULL,
  ciudad varchar(100) NOT NULL,
  pais varchar(80) NOT NULL,
  fecha_envio timestamptz NOT NULL,
  observaciones_envio varchar(2000),
  enviado_por uuid NOT NULL REFERENCES acceso.usuarios_sistema(id),
  registrado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
  fecha_entrega timestamptz,
  recibido_por varchar(150),
  observaciones_entrega varchar(2000),
  entregado_por uuid REFERENCES acceso.usuarios_sistema(id),
  entrega_registrada_en timestamptz,
  CHECK ((estado='ENVIADO' AND fecha_entrega IS NULL AND recibido_por IS NULL AND entregado_por IS NULL AND entrega_registrada_en IS NULL)
    OR (estado='ENTREGADO' AND fecha_entrega>=fecha_envio AND recibido_por IS NOT NULL AND entregado_por IS NOT NULL AND entrega_registrada_en IS NOT NULL))
);
CREATE OR REPLACE FUNCTION logistica.validar_entrega_pedido_broker() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pedido finanzas.pedidos_internacionales%ROWTYPE; abonado numeric;
BEGIN
  SELECT * INTO pedido FROM finanzas.pedidos_internacionales WHERE id=NEW.pedido_id FOR UPDATE;
  IF pedido.estado::text IN ('CANCELADO','REEMBOLSADO','LOTE_SUSTITUIDO') THEN
    RAISE EXCEPTION 'No se puede despachar o entregar un pedido cancelado, reembolsado o sustituido';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM logistica.contenedores_virtuales c
    WHERE c.id=pedido.contenedor_id AND c.broker_destino_id=NEW.broker_id AND c.empresa_exportadora_id=NEW.empresa_id)
    THEN RAISE EXCEPTION 'El pedido no está asignado al broker'; END IF;
  IF TG_OP='INSERT' AND NEW.estado<>'ENVIADO' THEN RAISE EXCEPTION 'Primero registra el envío'; END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.estado<>'ENVIADO' OR NEW.estado<>'ENTREGADO'
      OR (to_jsonb(NEW)-ARRAY['estado','fecha_entrega','recibido_por','observaciones_entrega','entregado_por','entrega_registrada_en'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['estado','fecha_entrega','recibido_por','observaciones_entrega','entregado_por','entrega_registrada_en'])
      THEN RAISE EXCEPTION 'El envío y la entrega registrados no se pueden reescribir'; END IF;
  END IF;
  IF NEW.estado='ENTREGADO' THEN
    SELECT COALESCE(SUM(monto_usd),0) INTO abonado FROM finanzas.transacciones_pagos
      WHERE pedido_id=pedido.id AND estado_pago='EXITOSO' AND monto_usd>0;
    IF pedido.monto_total_usd<=0 OR abonado<pedido.monto_total_usd
      THEN RAISE EXCEPTION 'No se puede entregar café con saldo pendiente'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validar_entrega_pedido_broker ON logistica.entregas_pedidos_broker;
CREATE TRIGGER validar_entrega_pedido_broker BEFORE INSERT OR UPDATE ON logistica.entregas_pedidos_broker
  FOR EACH ROW EXECUTE FUNCTION logistica.validar_entrega_pedido_broker();
`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await sequelize.transaction(transaction => sequelize.query(migrationSql, { transaction, logging:false }));
    console.log('Seguimiento de envíos y entregas de pedidos preparado.');
  } catch (error) { console.error('No se pudo preparar el seguimiento:', error.original?.code || error.name); process.exitCode=1; }
  finally { await sequelize.close(); }
}
