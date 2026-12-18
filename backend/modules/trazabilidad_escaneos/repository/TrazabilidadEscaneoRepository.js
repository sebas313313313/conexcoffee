import BaseRepository from '../../baseRepository.js';
import TrazabilidadEscaneo from '../TrazabilidadEscaneo.js';
import { sequelize } from '../../../config/database.js';
import { resultadosPublicos } from '../resultadosPublicos.js';

class TrazabilidadEscaneoRepository extends BaseRepository {
  constructor() {
    super(TrazabilidadEscaneo);
  }

  async consultarVistaPublica(tokenQrExterno) {
    return this.consultarFichaPublica(tokenQrExterno);
  }

  async consultarFichaPublica(token) {
    const [rows] = await sequelize.query(
      `SELECT q.codigo_suncho_precinto AS serial,q.tipo_precinto,q.muestra_destino,s.numero_saco_consecutivo,
              COALESCE(s.peso_neto_kg,CASE WHEN q.muestra_destino='LABORATORIO' THEN 1 WHEN q.muestra_destino='COMERCIAL' THEN 5 END) AS peso_neto_kg,
              COALESCE(s.estado_saco::text,q.estado::text) AS estado_saco,p.codigo_preoferta,
              p.proceso, p.secado, p.precio_esperado_cop,
              v.nombre AS variedad, v.especie,
              f.nombre_finca, f.departamento, f.municipio, f.vereda, f.altitud_msnm,
              f.foto_portada_url,COALESCE(f.imagenes,'[]'::jsonb) AS imagenes_finca,
              COALESCE(inspeccion.fotos_evidencia,'[]'::jsonb) AS imagenes_cafe,
              CASE WHEN fisico.id IS NOT NULL THEN jsonb_build_object(
                'codigo_analisis',fisico.codigo_analisis,'laboratorio',lab.nombre_laboratorio,'fecha_analisis',fisico.fecha_analisis,
                'humedad_porcentaje',fisico.humedad_porcentaje,'densidad_g_l',fisico.densidad_g_l,
                'actividad_agua_aw',fisico.actividad_agua_aw,'factor_rendimiento',fisico.factor_rendimiento,
                'malla_18_porcentaje',fisico.malla_18_porcentaje,'malla_17_porcentaje',fisico.malla_17_porcentaje,
                'malla_16_porcentaje',fisico.malla_16_porcentaje,'malla_15_porcentaje',fisico.malla_15_porcentaje,
                'malla_14_porcentaje',fisico.malla_14_porcentaje,'menor_malla_14_porcentaje',fisico.menor_malla_14_porcentaje,
                'defectos_primer_grupo',fisico.defectos_primer_grupo,'defectos_segundo_grupo',fisico.defectos_segundo_grupo,
                'es_conforme',fisico.es_conforme) END AS analisis_fisico,
              COALESCE(panel.hojas,'[]'::jsonb) AS hojas_catacion,
              concat_ws(' ', c.nombres, c.apellidos) AS productor_nombre,
              u.correo_electronico AS productor_correo
       FROM logistica.inventario_precintos_qr q
       LEFT JOIN logistica.sacos_cafe s ON s.precinto_id = q.id
       JOIN cosechas.preofertas p ON p.id = COALESCE(s.preoferta_id,q.muestra_preoferta_id)
       JOIN agronomia.fincas f ON f.id = p.finca_id
       JOIN personas.caficultores c ON c.id = p.caficultor_id
       JOIN acceso.usuarios_sistema u ON u.id = c.usuario_id
       JOIN agronomia.variedades_cafe v ON v.id = p.variedad_id
       LEFT JOIN LATERAL (
         SELECT i.fotos_evidencia FROM cosechas.inspecciones_finca i WHERE i.preoferta_id=p.id
         ORDER BY i.fecha_visita DESC,i.fecha_creacion DESC,i.id DESC LIMIT 1
       ) inspeccion ON true
       LEFT JOIN LATERAL (
         SELECT ef.* FROM calidad.evaluaciones_fisicas ef WHERE ef.preoferta_id=p.id
           AND ef.etapa='FASE_1_FINCA_MUESTRA'
           AND (p.laboratorio_asignado_id IS NULL OR ef.laboratorio_id=p.laboratorio_asignado_id)
         ORDER BY ef.fecha_creacion DESC,ef.id DESC LIMIT 1
       ) fisico ON true
       LEFT JOIN personas.laboratorios lab ON lab.id=fisico.laboratorio_id
       LEFT JOIN LATERAL (
         SELECT sc.id,m.id AS muestra_id FROM calidad.muestras_sesion_catacion m JOIN calidad.sesiones_catacion sc ON sc.id=m.sesion_id WHERE m.evaluacion_fisica_id=fisico.id
         ORDER BY sc.fecha_sesion DESC,sc.id DESC LIMIT 1
       ) sesion ON true
       LEFT JOIN LATERAL (
         SELECT jsonb_agg(jsonb_build_object('puntaje_sca',h.puntuacion_catador_individual,
           'detalle_evaluacion',h.detalle_evaluacion) ORDER BY a.catador_id) AS hojas
         FROM calidad.asignaciones_sesiones_catacion a
         LEFT JOIN calidad.hojas_catacion_cva h ON h.sesion_id=a.sesion_id AND h.muestra_sesion_id=sesion.muestra_id AND h.catador_id=a.catador_id
         WHERE a.sesion_id=sesion.id
       ) panel ON true
       WHERE q.token_qr_externo = :token AND q.estado IN ('VINCULADO_A_SACO','VINCULADO_A_MUESTRA')
       LIMIT 1`,
      { replacements: { token } }
    );
    const ficha=rows[0];
    if(!ficha)return null;
    const {analisis_fisico,hojas_catacion,...publica}=ficha;
    return {...publica,laboratorio:resultadosPublicos(analisis_fisico,hojas_catacion),imagenes_cafe:Array.isArray(ficha.imagenes_cafe)?ficha.imagenes_cafe
      .filter(foto=>foto?.tipo!=='productor')
      .map(foto=>typeof foto==='string'?foto:foto && typeof foto==='object'?{url:foto.url,tipo:foto.tipo}:null).filter(Boolean):[]};
  }

  async findSacoByTokenQrExterno(tokenQrExterno) {
    const [results] = await sequelize.query(
      `SELECT s.id 
       FROM logistica.sacos_cafe s
       JOIN logistica.inventario_precintos_qr p ON s.precinto_id = p.id
       WHERE p.token_qr_externo = :token LIMIT 1`,
      {
        replacements: { token: tokenQrExterno }
      }
    );
    return results?.[0]?.id || null;
  }
}

export default TrazabilidadEscaneoRepository;
