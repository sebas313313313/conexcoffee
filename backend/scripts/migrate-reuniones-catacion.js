import {pathToFileURL} from 'node:url';
import {sequelize} from '../config/database.js';

// Reinicio local autorizado: elimina únicamente las cataciones del modelo anterior.
export const migrationSql=`
SELECT pg_advisory_xact_lock(hashtext('conexcoffee.reuniones_catacion'));
DROP VIEW IF EXISTS logistica.vista_trazabilidad_tecnica;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='calidad' AND table_name='sesiones_catacion' AND column_name='evaluacion_fisica_id') THEN
  DROP TRIGGER IF EXISTS trg_recalcular_promedio_sesion_cva ON calidad.hojas_catacion_cva;
  UPDATE cosechas.preofertas p SET estado='PENDIENTE_EVALUACION_LAB',fecha_decision=NULL,motivo_decision=NULL
   WHERE p.estado='OFERTA_PUBLICADA' AND EXISTS(SELECT 1 FROM calidad.sesiones_catacion s
     JOIN calidad.evaluaciones_fisicas e ON e.id=s.evaluacion_fisica_id WHERE e.preoferta_id=p.id);
  DELETE FROM calidad.sesiones_catacion;
 END IF;
END $$;
DROP FUNCTION IF EXISTS calidad.fn_guardar_evaluacion_cva_desde_json(jsonb,uuid,uuid,numeric);
DROP FUNCTION IF EXISTS calidad.fn_recalcular_promedio_sesion_cva();
ALTER TABLE calidad.sesiones_catacion DROP COLUMN IF EXISTS evaluacion_fisica_id,
 DROP COLUMN IF EXISTS puntuacion_sca_global,DROP COLUMN IF EXISTS estado_estandar,DROP COLUMN IF EXISTS aprobado_para_exportacion,
 ADD COLUMN IF NOT EXISTS laboratorio_id uuid REFERENCES personas.laboratorios(id),
 ADD COLUMN IF NOT EXISTS creado_por uuid REFERENCES acceso.usuarios_sistema(id);
ALTER TABLE calidad.sesiones_catacion ALTER COLUMN laboratorio_id SET NOT NULL,ALTER COLUMN creado_por SET NOT NULL;
CREATE TABLE IF NOT EXISTS calidad.muestras_sesion_catacion (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sesion_id uuid NOT NULL REFERENCES calidad.sesiones_catacion(id) ON DELETE RESTRICT,
 evaluacion_fisica_id uuid NOT NULL UNIQUE REFERENCES calidad.evaluaciones_fisicas(id) ON DELETE RESTRICT,
 numero_muestra integer NOT NULL CHECK(numero_muestra>0),
 cantidad_tazas integer NOT NULL DEFAULT 5 CHECK(cantidad_tazas=5),
 UNIQUE(sesion_id,numero_muestra),UNIQUE(id,sesion_id)
);
ALTER TABLE calidad.hojas_catacion_cva DROP CONSTRAINT IF EXISTS hojas_catacion_cva_sesion_id_catador_id_numero_muestra_key,
 ADD COLUMN IF NOT EXISTS muestra_sesion_id uuid;
ALTER TABLE calidad.hojas_catacion_cva ALTER COLUMN muestra_sesion_id SET NOT NULL;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='hoja_muestra_reunion_fk') THEN
  ALTER TABLE calidad.hojas_catacion_cva ADD CONSTRAINT hoja_muestra_reunion_fk
   FOREIGN KEY(muestra_sesion_id,sesion_id) REFERENCES calidad.muestras_sesion_catacion(id,sesion_id),
   ADD CONSTRAINT hoja_panel_reunion_fk FOREIGN KEY(sesion_id,catador_id) REFERENCES calidad.asignaciones_sesiones_catacion(sesion_id,catador_id),
   ADD CONSTRAINT hoja_muestra_catador_unica UNIQUE(muestra_sesion_id,catador_id);
 END IF;
END $$;
CREATE OR REPLACE FUNCTION calidad.proteger_hoja_muestra_finalizada() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.puntuacion_catador_individual IS NOT NULL THEN RAISE EXCEPTION 'La hoja de esta muestra ya fue finalizada y no se puede modificar'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS proteger_hoja_muestra_finalizada ON calidad.hojas_catacion_cva;
CREATE TRIGGER proteger_hoja_muestra_finalizada BEFORE UPDATE OR DELETE ON calidad.hojas_catacion_cva
 FOR EACH ROW EXECUTE FUNCTION calidad.proteger_hoja_muestra_finalizada();
CREATE VIEW logistica.vista_trazabilidad_tecnica AS
 SELECT prec.token_qr_externo,prec.codigo_suncho_precinto,s.numero_saco_consecutivo,s.peso_neto_kg,s.estado_saco,s.qr_interno_canjeado,
  f.nombre_finca,f.latitud AS finca_latitud,f.longitud AS finca_longitud,p.codigo_preoferta,p.cantidad_kg AS preoferta_kg,
  ef.humedad_porcentaje,ef.actividad_agua_aw,ef.densidad_g_l,ef.factor_rendimiento,ef.defectos_primer_grupo,ef.defectos_segundo_grupo,
  panel.puntaje AS puntuacion_sca_global,
  CASE WHEN panel.puntaje IS NULL THEN 'PENDIENTE' ELSE 'COMPLETA' END AS estado_estandar,
  (p.estado IN ('OFERTA_PUBLICADA','CONTRATADA') AND panel.puntaje IS NOT NULL) AS aprobado_para_exportacion,
  detalle.descriptores_fragancia_aroma,detalle.descriptores_sabor,detalle.tipo_defecto,
  cont.codigo_contenedor,cont.puerto_embarque_colombia,cont.puerto_destino,cont.estado AS estado_contenedor
 FROM logistica.sacos_cafe s JOIN logistica.inventario_precintos_qr prec ON prec.id=s.precinto_id
 JOIN cosechas.preofertas p ON p.id=s.preoferta_id JOIN agronomia.fincas f ON f.id=p.finca_id
 LEFT JOIN calidad.evaluaciones_fisicas ef ON ef.preoferta_id=p.id AND ef.etapa='FASE_1_FINCA_MUESTRA'
 LEFT JOIN calidad.muestras_sesion_catacion m ON m.evaluacion_fisica_id=ef.id
 LEFT JOIN LATERAL(SELECT AVG(h.puntuacion_catador_individual) AS puntaje FROM calidad.hojas_catacion_cva h
  WHERE h.muestra_sesion_id=m.id AND h.puntuacion_catador_individual IS NOT NULL
  HAVING count(*)>0 AND count(*)=(SELECT count(*) FROM calidad.asignaciones_sesiones_catacion a WHERE a.sesion_id=m.sesion_id)) panel ON true
 LEFT JOIN LATERAL(SELECT h.detalle_evaluacion->'grupos'->0->'respuestas'->'descriptoresFragancia' AS descriptores_fragancia_aroma,
  h.detalle_evaluacion->'grupos'->0->'respuestas'->'descriptoresSabor' AS descriptores_sabor,
  h.detalle_evaluacion->'grupos'->0->'uniformidad'->>'tipoDefecto' AS tipo_defecto FROM calidad.hojas_catacion_cva h
  WHERE h.muestra_sesion_id=m.id ORDER BY h.fecha_catacion LIMIT 1) detalle ON true
 LEFT JOIN logistica.contenedores_virtuales cont ON cont.id=s.contenedor_id;
`;
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
 try {await sequelize.transaction(transaction=>sequelize.query(migrationSql,{transaction,logging:false}));console.log('Modelo único de reuniones y muestras preparado. Cataciones anteriores reiniciadas; análisis físicos conservados.');}
 catch(error){console.error('No se pudo migrar catación:',error.original?.message||error.message);process.exitCode=1;}
 finally{await sequelize.close();}
}
