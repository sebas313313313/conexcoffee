import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { DomainError } from '../../../utils/DomainError.js';
import { ERROR_CATALOG } from '../../../utils/errorCatalog.js';
import Preoferta from '../Preoferta.js';
import EvaluacionFisica from '../../evaluaciones_fisicas/EvaluacionFisica.js';
import SesionCatacion from '../../sesiones_catacion/SesionCatacion.js';
import AsignacionSesionCatacion from '../../sesiones_catacion/AsignacionSesionCatacion.js';
import HojaCatacionCva from '../../hojas_catacion_cva/HojaCatacionCva.js';
import { physicalDetails } from '../../evaluaciones_fisicas/physicalDetails.js';
import { validateGroupedDetail } from '../../hojas_catacion_cva/groupedDetail.js';
import { assertHojaEditable } from '../../hojas_catacion_cva/finalization.js';
import trmService from '../../../services/TrmService.js';
import { validateCommercialInput, commercialConfiguration, commercialWeight } from './commercialConfiguration.js';
import webPushService from '../../../services/WebPushService.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const invalid = (message) => new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code, message, null, 422);
const forbidden = () => new DomainError(ERROR_CATALOG.ROLE_UNAUTHORIZED.code, 'No tienes acceso a esta preoferta', null, 403);
const OPEN = ['EN_INSPECCION_CAMPO', 'PENDIENTE_EVALUACION_LAB'];

export function describeFlow(row) {
  const total = Number(row.catadores_total || 0);
  const completed = Number(row.catadores_completados || 0);
  let estadoFlujo = 'Pendiente de asignar AT';
  if (row.asistente_tecnico_id) estadoFlujo = 'AT asignado · Pendiente de laboratorio';
  if (row.laboratorio_asignado_id) estadoFlujo = 'Laboratorio asignado · Pendiente de análisis físico';
  if (row.evaluacion_fisica_id) estadoFlujo = 'Análisis físico registrado · Pendiente de catadores';
  if (total > 0) estadoFlujo = `En catación · ${completed}/${total} resultados`;
  const ready = Boolean(row.evaluacion_fisica_id && total > 0 && completed === total);
  if (ready) estadoFlujo = 'Resultados completos · Pendiente de publicación por empresa';
  const closed = { OFERTA_PUBLICADA: 'Oferta publicada · Disponible para compradores', CONTRATADA: 'Oferta vendida', RECHAZADA_CALIDAD: 'No aprobada para publicación',
    CANCELADA: 'Cancelada', EXPIRADA: 'Expirada', OFERTA_LIBRE: 'Oferta libre', EN_NEGOCIACION: 'En negociación' };
  if (closed[row.estado]) estadoFlujo = closed[row.estado];
  return { ...row, estado_flujo: estadoFlujo,
    puede_asignar_tecnico: ['OFERTA_DIRECTA_ASIGNADA', 'EN_INSPECCION_CAMPO', 'PENDIENTE_EVALUACION_LAB'].includes(row.estado)
      && !row.asistente_tecnico_id && !row.inspeccion_finca_id
      && !row.laboratorio_asignado_id && !row.evaluacion_fisica_id && !row.sesion_catacion_id,
    puede_asignar_laboratorio: OPEN.includes(row.estado) && Boolean(row.asistente_tecnico_id) && !row.evaluacion_fisica_id,
    puede_decidir: ready && OPEN.includes(row.estado),
    catadores_total: total, catadores_completados: completed };
}

export default class PreofertaWorkflowService {
  constructor(trm = trmService) { this.trm = trm; }
  async snapshots(ids, transaction) {
    if (!ids.length) return [];
    const [rows] = await sequelize.query(`
      SELECT p.id, p.estado, p.asistente_tecnico_id, p.laboratorio_asignado_id,
        (SELECT i.id FROM cosechas.inspecciones_finca i WHERE i.preoferta_id=p.id ORDER BY i.fecha_creacion DESC,i.id DESC LIMIT 1) AS inspeccion_finca_id,
        l.nombre_laboratorio AS laboratorio_asignado, ef.id AS evaluacion_fisica_id,
        ef.es_conforme AS analisis_fisico_conforme, s.id AS sesion_catacion_id, o.precio_kg_usd,
        o.precio_kg_cop,o.trm_cop,o.fecha_trm,o.empaque_kg AS empaque_publicado_kg,o.instrucciones_empaque,
        p.cantidad_kg AS peso_pergamino_kg, ef.factor_rendimiento,
        t.estado AS estado_trilla, t.excelso_kg AS excelso_trilla_kg,
        t.malla AS malla_trilla,
        CASE WHEN t.estado='consolidado' THEN t.empaque_kg END AS empaque_trilla,
        COUNT(DISTINCT a.catador_id)::int AS catadores_total,
        COALESCE(ARRAY_AGG(DISTINCT a.catador_id) FILTER (WHERE a.catador_id IS NOT NULL), ARRAY[]::uuid[]) AS catador_ids,
        COUNT(DISTINCT a.catador_id) FILTER (WHERE h.puntuacion_catador_individual IS NOT NULL)::int AS catadores_completados,
        AVG(h.puntuacion_catador_individual) AS resultado_catacion,
        STRING_AGG(DISTINCT h.conclusion_catador, E'\\n') AS conclusiones_catacion
      FROM cosechas.preofertas p
      LEFT JOIN personas.laboratorios l ON l.id = p.laboratorio_asignado_id
      LEFT JOIN cosechas.ofertas_publicadas o ON o.preoferta_id=p.id
      LEFT JOIN cosechas.trillas t ON t.preoferta_id=p.id
      LEFT JOIN LATERAL (
        SELECT e.* FROM calidad.evaluaciones_fisicas e WHERE e.preoferta_id = p.id
          AND e.etapa = 'FASE_1_FINCA_MUESTRA'
          AND (p.laboratorio_asignado_id IS NULL OR e.laboratorio_id = p.laboratorio_asignado_id)
        ORDER BY e.fecha_creacion DESC, e.id DESC LIMIT 1
      ) ef ON true
      LEFT JOIN LATERAL (
        SELECT sc.id FROM calidad.sesiones_catacion sc WHERE sc.evaluacion_fisica_id = ef.id
        ORDER BY sc.fecha_sesion DESC, sc.id DESC LIMIT 1
      ) s ON true
      LEFT JOIN calidad.asignaciones_sesiones_catacion a ON a.sesion_id = s.id
      LEFT JOIN calidad.hojas_catacion_cva h ON h.sesion_id = s.id AND h.catador_id = a.catador_id
      WHERE p.id IN (:ids)
      GROUP BY p.id, l.nombre_laboratorio, ef.id, ef.es_conforme, ef.factor_rendimiento, s.id, o.preoferta_id,t.id`,
    { replacements: { ids }, transaction });
    return rows.map(row => describeFlow({ ...row, ...commercialWeight(row) }));
  }

  async empresaDe(actor, transaction) {
    if (actor?.userRole !== 'EMPRESA_EXPORTADORA') throw forbidden();
    const [rows] = await sequelize.query(
      'SELECT id FROM personas.empresas_exportadoras WHERE usuario_id = :uid LIMIT 1',
      { replacements: { uid: actor.userId }, transaction });
    if (!rows[0]) throw forbidden();
    return rows[0].id;
  }

  async deEmpresa(id, actor, transaction) {
    const empresaId = await this.empresaDe(actor, transaction);
    const pre = await Preoferta.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!pre) throw invalid('La preoferta no existe');
    if (pre.empresa_aliada_asignada_id) {
      if (pre.empresa_aliada_asignada_id !== empresaId) throw forbidden();
    } else {
      const [rows] = await sequelize.query(
        'SELECT id FROM personas.caficultores WHERE id = :id AND empresa_exportadora_id = :empresaId',
        { replacements: { id: pre.caficultor_id, empresaId }, transaction });
      if (!rows.length) throw forbidden();
    }
    return { pre, empresaId };
  }

  async deLaboratorio(id, actor, transaction) {
    if (actor?.userRole !== 'LABORATORIO') throw forbidden();
    const pre = await Preoferta.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    const [rows] = await sequelize.query(
      'SELECT id, empresa_id FROM personas.laboratorios WHERE usuario_id = :uid AND activo = true LIMIT 1',
      { replacements: { uid: actor.userId }, transaction });
    const lab = rows[0];
    if (!pre || !lab || pre.laboratorio_asignado_id !== lab.id) throw forbidden();
    if (!OPEN.includes(pre.estado)) throw invalid('La preoferta ya no está en evaluación');
    return { pre, lab };
  }

  async asignarLaboratorio(id, laboratorioId, actor) {
    if (!UUID.test(String(laboratorioId))) throw invalid('Selecciona un laboratorio válido');
    return sequelize.transaction(async (transaction) => {
      const { pre, empresaId } = await this.deEmpresa(id, actor, transaction);
      const [flow] = await this.snapshots([id], transaction);
      if (!flow.puede_asignar_laboratorio) throw invalid('Asigna primero el AT. El laboratorio puede cambiarse hasta registrar el análisis físico');
      const [labs] = await sequelize.query(
        'SELECT id FROM personas.laboratorios WHERE id = :laboratorioId AND empresa_id = :empresaId AND activo = true',
        { replacements: { laboratorioId, empresaId }, transaction });
      if (!labs.length) throw invalid('Selecciona un laboratorio activo de tu empresa');
      const changed=pre.laboratorio_asignado_id!==laboratorioId;
      await pre.update({ laboratorio_asignado_id: laboratorioId, estado: 'PENDIENTE_EVALUACION_LAB' }, { transaction });
      if(changed)await webPushService.enqueue('LAB',id,{transaction,targetIds:[laboratorioId]});
      return pre;
    });
  }

  async registrarAnalisis(id, input, actor) {
    const detail = physicalDetails(input);
    const fields = { peso_muestra_analizada_gramos: 9999.99, humedad_porcentaje: 100,
      densidad_g_l: 9999.99, actividad_agua_aw: 1, factor_rendimiento: 999.99 };
    for (const [field, max] of Object.entries(fields)) {
      if (input?.[field] === '' || !Number.isFinite(Number(input?.[field])) || Number(input[field]) <= 0 || Number(input[field]) > max) {
        throw invalid('Completa los valores medidos del análisis físico');
      }
    }
    if (!String(input?.analista_nombre || '').trim() || typeof input.es_conforme !== 'boolean') throw invalid('Indica el analista y el resultado físico');
    for (const field of ['defectos_primer_grupo', 'defectos_segundo_grupo']) {
      if (!Number.isInteger(Number(input[field] ?? 0)) || Number(input[field] ?? 0) < 0) throw invalid('El conteo de defectos debe ser un entero positivo o cero');
    }
    return sequelize.transaction(async (transaction) => {
      const { pre, lab } = await this.deLaboratorio(id, actor, transaction);
      const [flow] = await this.snapshots([id], transaction);
      if (flow.evaluacion_fisica_id) throw invalid('La preoferta ya tiene análisis físico registrado');
      const analysis=await EvaluacionFisica.create({
        codigo_analisis: `FIS-${randomUUID().replace(/-/g, '').slice(0, 24)}`,
        etapa: 'FASE_1_FINCA_MUESTRA', preoferta_id: pre.id, laboratorio_id: lab.id,
        analista_nombre: input.analista_nombre.trim().slice(0, 100), fecha_analisis: new Date(),
        ...Object.fromEntries(Object.keys(fields).map((field) => [field, Number(input[field])])),
        defectos_primer_grupo: Number(input.defectos_primer_grupo ?? 0),
        defectos_segundo_grupo: Number(input.defectos_segundo_grupo ?? 0), es_conforme: input.es_conforme,
        ...detail,
      }, { transaction });
      await webPushService.enqueue('FISICO',id,{transaction,eventKey:`fisico:${analysis.id}`});
      return analysis;
    });
  }

  async asignarCatadores(id, catadorIds, actor, evaluacionId = null) {
    if (!Array.isArray(catadorIds) || !catadorIds.length || catadorIds.length > 20 ||
      new Set(catadorIds).size !== catadorIds.length || catadorIds.some((cid) => !UUID.test(String(cid)))) {
      throw invalid('Selecciona entre 1 y 20 catadores distintos');
    }
    return sequelize.transaction(async (transaction) => {
      const { lab } = await this.deLaboratorio(id, actor, transaction);
      const [flow] = await this.snapshots([id], transaction);
      if (!flow.evaluacion_fisica_id) throw invalid('Registra primero el análisis físico');
      if (evaluacionId && evaluacionId !== flow.evaluacion_fisica_id) {
        throw invalid('El análisis seleccionado ya no es el vigente de esta preoferta. Actualiza el listado');
      }
      const [catadores] = await sequelize.query(
        'SELECT id FROM personas.catadores WHERE id IN (:ids) AND laboratorio_id = :labId AND activo = true',
        { replacements: { ids: catadorIds, labId: lab.id }, transaction });
      if (catadores.length !== catadorIds.length) throw invalid('Los catadores deben estar activos y pertenecer al laboratorio');
      let sesion = flow.sesion_catacion_id ? await SesionCatacion.findByPk(flow.sesion_catacion_id, { transaction }) : null;
      if (!sesion) sesion = await SesionCatacion.create({
        codigo_sesion: `CVA-${randomUUID().replace(/-/g, '').slice(0, 24)}`,
        titulo: 'Catación de muestra de preoferta', objetivo: 'Evaluación sensorial para publicación de oferta',
        evaluacion_fisica_id: flow.evaluacion_fisica_id, empresa_creadora_id: lab.empresa_id,
      }, { transaction });
      for (const catador_id of catadorIds) {
        const [,created]=await AsignacionSesionCatacion.findOrCreate({ where: { sesion_id: sesion.id, catador_id }, transaction });
        if(created)await webPushService.enqueue('CATADOR',id,{transaction,targetIds:[catador_id],eventKey:`catador:${sesion.id}:${catador_id}`});
      }
      return sesion;
    });
  }

  async registrarCatacion(sesionId, input, actor) {
    if (actor?.userRole !== 'CATADOR') throw forbidden();
    validateGroupedDetail(input?.detalle_evaluacion);
    const score = Number(input?.puntuacion_catador);
    if (input?.puntuacion_catador == null || input.puntuacion_catador === '' || !Number.isFinite(score) || score < 0 || score > 100) throw invalid('Indica un puntaje SCA entre 0 y 100');
    return sequelize.transaction(async (transaction) => {
      // Mismo orden de bloqueo que la asignación y la decisión: preoferta antes de sesión.
      const reference = await SesionCatacion.findByPk(sesionId, { transaction });
      if (!reference) throw invalid('La sesión no existe');
      const physical = await EvaluacionFisica.findByPk(reference.evaluacion_fisica_id, { transaction });
      const pre = physical && await Preoferta.findByPk(physical.preoferta_id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!pre || !OPEN.includes(pre.estado)) throw invalid('La preoferta ya no está en evaluación');
      const sesion = await SesionCatacion.findByPk(sesionId, { transaction, lock: transaction.LOCK.UPDATE });
      const [catadores] = await sequelize.query(
        'SELECT id FROM personas.catadores WHERE usuario_id = :uid AND activo = true LIMIT 1',
        { replacements: { uid: actor.userId }, transaction });
      const catadorId = catadores[0]?.id;
      const asignacion = catadorId && await AsignacionSesionCatacion.findOne({
        where: { sesion_id: sesionId, catador_id: catadorId }, transaction });
      if (!asignacion) throw forbidden();
      const [hoja] = await HojaCatacionCva.findOrCreate({ where: { sesion_id: sesionId, catador_id: catadorId }, transaction });
      assertHojaEditable(hoja, asignacion);
      await hoja.update({ puntuacion_catador_individual: score,
        conclusion_catador: String(input.conclusion_catador || '').trim(),
        detalle_evaluacion: input.detalle_evaluacion || null, fecha_catacion: new Date() }, { transaction });
      // Confirmar la persistencia antes de marcar la asignación como terminada.
      const saved = await HojaCatacionCva.findByPk(hoja.id, { transaction });
      if (!saved || saved.puntuacion_catador_individual == null || Number(saved.puntuacion_catador_individual) !== score) {
        throw invalid('No se pudo confirmar el guardado de la hoja. La catación sigue pendiente; vuelve a enviar el resultado');
      }
      await asignacion.update({ estado: 'COMPLETADA' }, { transaction });
      const hojas = await HojaCatacionCva.findAll({ where: { sesion_id: sesionId,
        puntuacion_catador_individual: { [Op.ne]: null } }, transaction });
      const promedio = hojas.reduce((sum, h) => sum + Number(h.puntuacion_catador_individual), 0) / hojas.length;
      await sesion.update({ puntuacion_sca_global: promedio }, { transaction });
      await webPushService.enqueue('CATACION',pre.id,{transaction,eventKey:`hoja:${hoja.id}`});
      const assigned=await AsignacionSesionCatacion.count({where:{sesion_id:sesionId},transaction});
      if(assigned>0 && hojas.length===assigned)await webPushService.enqueue('COMPLETA',pre.id,{transaction,eventKey:`completa:${sesionId}`});
      return { ...sesion.toJSON(), estado: 'Completada', unido: true,
        mi_puntuacion: score, mi_hoja_id: hoja.id, detalle_evaluacion: hoja.detalle_evaluacion,
        conclusion_catador: hoja.conclusion_catador, fecha_catacion: hoja.fecha_catacion };
    });
  }

  async decidir(id, input, actor) {
    if (!['PUBLICAR', 'NO_PUBLICAR'].includes(input?.decision)) throw invalid('Selecciona publicar como oferta o no publicar');
    if(input.decision==='PUBLICAR')validateCommercialInput(input);
    return sequelize.transaction(async (transaction) => {
      const { pre } = await this.deEmpresa(id, actor, transaction);
      const [flow] = await this.snapshots([id], transaction);
      if (!flow.puede_decidir) throw invalid('Espera los resultados de todos los catadores antes de publicar la oferta');
      if (input.decision === 'PUBLICAR') {
        const trm = await this.trm.current();
        if ((input.trm_cop != null && Number(input.trm_cop)!==trm.tasa) || (input.fecha_trm && input.fecha_trm!==trm.fecha)) throw invalid('La TRM cambió. Cierra y abre de nuevo el modal para revisar el precio actualizado');
        if (!(Number(flow.cantidad_kg_configurada) > 0)) throw invalid('El laboratorio debe registrar un factor de rendimiento válido (kg de pergamino por 70 kg de excelso) para estimar la oferta, o debe existir una trilla consolidada con peso real');
        const config = commercialConfiguration(input, trm, flow.cantidad_kg_configurada);
        const [trillas] = await sequelize.query("SELECT empaque_kg FROM cosechas.trillas WHERE preoferta_id=:id AND estado='consolidado'",{replacements:{id},transaction});
        if(trillas[0] && Number(trillas[0].empaque_kg)!==config.empaque_kg)throw invalid('El empaque de publicación debe coincidir con el empaque confirmado en trilla');
        await sequelize.query(`INSERT INTO cosechas.ofertas_publicadas(preoferta_id,precio_kg_usd,precio_kg_cop,trm_cop,fecha_trm,empaque_kg,instrucciones_empaque,cantidad_kg_configurada)
          VALUES(:id,:precio_kg_usd,:precio_kg_cop,:trm_cop,:fecha_trm,:empaque_kg,:instrucciones_empaque,:cantidad_kg_configurada)
          ON CONFLICT(preoferta_id) DO UPDATE SET precio_kg_usd=EXCLUDED.precio_kg_usd,precio_kg_cop=EXCLUDED.precio_kg_cop,
            trm_cop=EXCLUDED.trm_cop,fecha_trm=EXCLUDED.fecha_trm,empaque_kg=EXCLUDED.empaque_kg,
            instrucciones_empaque=EXCLUDED.instrucciones_empaque,cantidad_kg_configurada=EXCLUDED.cantidad_kg_configurada,fecha_publicacion=now()`,
        { replacements: { id, ...config }, transaction });
        await webPushService.enqueue('PUBLICACION',id,{transaction,eventKey:`publicacion:${id}`});
      }
      return pre.update({ estado: input.decision === 'PUBLICAR' ? 'OFERTA_PUBLICADA' : 'RECHAZADA_CALIDAD',
        motivo_decision: String(input.motivo || '').trim() || null, fecha_decision: new Date() }, { transaction });
    });
  }

  async resultadosEmpresa(id, actor) {
    return sequelize.transaction(async transaction => {
      const { pre } = await this.deEmpresa(id, actor, transaction);
      return this.resultadosConsulta(pre,transaction);
    });
  }

  // Lectura compartida: el llamador debe comprobar el acceso al registro.
  async resultadosConsulta(pre,transaction) {
      const id=pre.id;
      const [flow] = await this.snapshots([id], transaction);
      const physical = flow.evaluacion_fisica_id
        ? await EvaluacionFisica.findByPk(flow.evaluacion_fisica_id, { transaction }) : null;
      const [catadores] = flow.sesion_catacion_id ? await sequelize.query(`
        SELECT a.catador_id, TRIM(CONCAT_WS(' ', c.nombres, c.apellidos)) AS nombre,
          h.id AS hoja_id, h.puntuacion_catador_individual AS puntaje_sca,
          h.conclusion_catador, h.fecha_catacion, h.detalle_evaluacion
        FROM calidad.asignaciones_sesiones_catacion a
        JOIN personas.catadores c ON c.id = a.catador_id
        LEFT JOIN calidad.hojas_catacion_cva h ON h.sesion_id = a.sesion_id AND h.catador_id = a.catador_id
        WHERE a.sesion_id = :sesionId ORDER BY c.nombres, c.apellidos, a.catador_id`,
      { replacements: { sesionId: flow.sesion_catacion_id }, transaction }) : [[]];
      return { preoferta_id: pre.id, codigo: pre.codigo_preoferta, ...flow,
        analisis_fisico: physical?.toJSON() ?? null, catadores, inspeccion:await this.inspeccionCampo(id,transaction) };
  }

  async detalleEmpresa(id,actor){
    return sequelize.transaction(async transaction=>{
      await this.deEmpresa(id,actor,transaction);
      const detail = await this.detalleConsulta(id, transaction);
      const [rows] = await sequelize.query(`SELECT
        CASE WHEN o.id IS NOT NULL THEN jsonb_build_object(
          'id', o.id, 'variedad', o.variedad, 'publicada_en', o.publicada_en,
          'imagenes', o.imagenes_almacenamiento, 'clasificadas', o.condiciones_version = '2026-12-16'
        ) END AS publicacion_origen,
        f.certificacion_pdf_nombre,
        COALESCE((SELECT jsonb_agg(jsonb_build_object('tipo', a.tipo, 'nombre', a.nombre) ORDER BY a.tipo)
          FROM cosechas.preoferta_analisis_adjuntos a WHERE a.preoferta_id = p.id), '[]'::jsonb) AS analisis_adjuntos
        FROM cosechas.preofertas p
        LEFT JOIN agronomia.fincas f ON f.id = p.finca_id AND f.caficultor_id = p.caficultor_id
        LEFT JOIN LATERAL (
          SELECT o.id, o.variedad, o.publicada_en, o.imagenes_almacenamiento, o.condiciones_version
          FROM cosechas.ofertas_productores_externos o
          JOIN personas.productores_externos pe ON pe.id = o.productor_externo_id
          WHERE pe.caficultor_id = p.caficultor_id AND o.publicada_en IS NOT NULL AND o.vinculada_en IS NOT NULL
          ORDER BY o.vinculada_en DESC, o.id DESC LIMIT 1
        ) o ON TRUE WHERE p.id = :id`, { transaction, replacements: { id }, logging: false });
      return { ...detail, ...rows[0] };
    });
  }

  async documentoEmpresa(id, tipo, actor) {
    if (!UUID.test(String(id)) || !['finca', 'fisico', 'sensorial'].includes(tipo)) throw invalid('Selecciona un documento válido');
    return sequelize.transaction(async (transaction) => {
      const { pre } = await this.deEmpresa(id, actor, transaction);
      const [rows] = tipo === 'finca'
        ? await sequelize.query(`SELECT certificacion_pdf_nombre AS nombre, 'application/pdf' AS contenido_tipo,
            certificacion_pdf_bytes AS contenido FROM agronomia.fincas
            WHERE id = :fincaId AND caficultor_id = :caficultorId AND certificacion_pdf_bytes IS NOT NULL`, {
            transaction, replacements: { fincaId: pre.finca_id, caficultorId: pre.caficultor_id }, logging: false,
          })
        : await sequelize.query(`SELECT nombre, contenido_tipo, contenido FROM cosechas.preoferta_analisis_adjuntos
            WHERE preoferta_id = :id AND tipo = :tipo`, { transaction, replacements: { id, tipo }, logging: false });
      if (!rows.length) throw new DomainError(ERROR_CATALOG.NOT_FOUND.code, 'No se encontró el documento.', null, 404);
      return rows[0];
    });
  }

  // Lectura compartida, invocada después de autorizar empresa o broker.
  async detalleConsulta(id,transaction){
      const [rows]=await sequelize.query(`SELECT p.*,
        jsonb_build_object('id',eo.id,'nombre',eo.razon_social,'telefono',eo.telefono_contacto,
          'correo',ue.correo_electronico) AS empresa_oferta,
        jsonb_build_object('id',c.id,'nombres',c.nombres,'apellidos',c.apellidos,'tipo_documento',c.tipo_documento,
          'numero_documento',c.numero_documento,'telefono_movil',c.telefono_movil,'correo_electronico',u.correo_electronico,
          'departamento',c.departamento,'municipio',c.municipio,'direccion',c.direccion,
          'estado_verificacion',c.estado_verificacion,'empresa_nombre',e.razon_social) AS productor,
        CASE WHEN f.id IS NULL THEN NULL ELSE jsonb_build_object('id',f.id,'nombre_finca',f.nombre_finca,
          'departamento',f.departamento,'municipio',f.municipio,'vereda',f.vereda,'latitud',f.latitud,'longitud',f.longitud,
          'altitud_msnm',f.altitud_msnm,'area_total_hectareas',f.area_total_hectareas,
          'area_cafe_hectareas',f.area_cafe_hectareas,'area_otros_cultivos_hectareas',f.area_otros_cultivos_hectareas,
          'area_protegida_hectareas',f.area_protegida_hectareas,'tipo_manejo',f.tipo_manejo,
          'historia_familiar',f.historia_familiar,'certificaciones',f.certificaciones,'foto_portada_url',f.foto_portada_url,'imagenes',f.imagenes) END AS finca,
        v.nombre AS variedad,v.especie
        FROM cosechas.preofertas p
        JOIN personas.caficultores c ON c.id=p.caficultor_id
        LEFT JOIN acceso.usuarios_sistema u ON u.id=c.usuario_id
        LEFT JOIN personas.empresas_exportadoras e ON e.id=c.empresa_exportadora_id
        LEFT JOIN personas.empresas_exportadoras eo ON eo.id=COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)
        LEFT JOIN acceso.usuarios_sistema ue ON ue.id=eo.usuario_id
        LEFT JOIN agronomia.fincas f ON f.id=p.finca_id
        LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id WHERE p.id=:id`,{transaction,replacements:{id},logging:false});
      if(!rows[0])throw invalid('No se encontró el detalle de la preoferta');
      const [flow]=await this.snapshots([id],transaction);
      return {...rows[0],flujo:flow,inspeccion:await this.inspeccionCampo(id,transaction)};
  }

  async inspeccionCampo(id,transaction){
    const [rows]=await sequelize.query(`SELECT to_jsonb(i)||jsonb_build_object('tecnico_nombre',concat_ws(' ',t.nombres,t.apellidos)) AS inspeccion
      FROM cosechas.inspecciones_finca i LEFT JOIN personas.asistentes_tecnicos t ON t.id=i.asistente_tecnico_id
      WHERE i.preoferta_id=:id ORDER BY i.fecha_visita DESC,i.fecha_creacion DESC,i.id DESC LIMIT 1`,{transaction,replacements:{id},logging:false});
    return rows[0]?.inspeccion ?? null;
  }
}
