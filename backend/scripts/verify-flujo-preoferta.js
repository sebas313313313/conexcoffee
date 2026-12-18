import ReunionService from '../modules/sesiones_catacion/services/SesionCatacionService.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sequelize } from '../config/database.js';
import Preoferta from '../modules/preofertas/Preoferta.js';
import PreofertaService from '../modules/preofertas/services/PreofertaService.js';
import PreofertaRepository from '../modules/preofertas/repository/PreofertaRepository.js';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';
import Hoja from '../modules/hojas_catacion_cva/HojaCatacionCva.js';
import EvaluacionFisica from '../modules/evaluaciones_fisicas/EvaluacionFisica.js';
import { createGroups, groupedDetail } from '../../frontend/src/features/catador/lib/groupedCupping.js';
import { WebPushService } from '../services/WebPushService.js';
import InspeccionService from '../modules/inspecciones_finca/services/InspeccionFincaService.js';
import InspeccionRepository from '../modules/inspecciones_finca/repository/InspeccionFincaRepository.js';

// Prueba contra PostgreSQL con perfiles existentes. Todos los registros de prueba
// y decisiones se revierten: no modifica las preofertas reales.
sequelize.options.logging = false;
const originalTransaction = sequelize.transaction.bind(sequelize);
let transaction;
try {
  transaction = await originalTransaction();
  const [profiles] = await sequelize.query(`SELECT p.id AS original_id, e.id AS empresa_id, e.usuario_id AS empresa_usuario,
    t.id AS tecnico_id, t.usuario_id AS tecnico_usuario, c.usuario_id AS productor_usuario,
    l.id AS laboratorio_id, l.usuario_id AS laboratorio_usuario
    FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id = p.caficultor_id
    JOIN personas.empresas_exportadoras e ON e.id = COALESCE(p.empresa_aliada_asignada_id, c.empresa_exportadora_id)
    JOIN personas.asistentes_tecnicos t ON t.empresa_id = e.id AND t.activo = true
    JOIN personas.laboratorios l ON l.empresa_id = e.id AND l.activo = true
    WHERE EXISTS (SELECT 1 FROM personas.catadores ca WHERE ca.laboratorio_id = l.id AND ca.activo = true)
    LIMIT 1`, { transaction });
  assert.ok(profiles.length, 'Se requiere una empresa con AT, laboratorio y catador activos para verificar el flujo');
  const profile = profiles[0];
  const [tasters] = await sequelize.query('SELECT id, usuario_id FROM personas.catadores WHERE laboratorio_id = :lab AND activo = true LIMIT 2',
    { replacements: { lab: profile.laboratorio_id }, transaction });
  const pushPrefix=`https://push.example.test/rollback-${randomUUID()}/`;
  const users=[...new Set([profile.empresa_usuario,profile.tecnico_usuario,profile.laboratorio_usuario,profile.productor_usuario,...tasters.map(t=>t.usuario_id)].filter(Boolean))];
  for(const uid of users)await sequelize.query(`INSERT INTO acceso.suscripciones_web_push(endpoint,usuario_id,p256dh,auth)
    VALUES(:endpoint,:uid,'test-public-key','test-auth')`,{transaction,replacements:{endpoint:pushPrefix+uid,uid}});
  sequelize.transaction = (options, callback) => {
    if (typeof options === 'function') return options(transaction);
    if (typeof callback === 'function') return callback(transaction);
    return originalTransaction({ ...options, transaction });
  };
  const workflow = new Workflow({ current: async () => ({ tasa: 4000, fecha: '2026-12-09' }) });
  const reuniones = new ReunionService();
  const service = new PreofertaService(new PreofertaRepository());
  const company = { userId: profile.empresa_usuario, userRole: 'EMPRESA_EXPORTADORA' };
  const laboratory = { userId: profile.laboratorio_usuario, userRole: 'LABORATORIO' };
  const original = await Preoferta.findByPk(profile.original_id, { transaction });
  const base = original.toJSON();
  delete base.id;
  for (const decision of ['PUBLICAR', 'NO_PUBLICAR']) {
    const pre = await Preoferta.create({ ...base, codigo_preoferta: `TEST-${randomUUID().slice(0, 12)}`,
      empresa_aliada_asignada_id: profile.empresa_id, estado: 'OFERTA_DIRECTA_ASIGNADA',
      asistente_tecnico_id: null, laboratorio_asignado_id: null, fecha_decision: null, motivo_decision: null }, { transaction });
    const detail=await workflow.detalleEmpresa(pre.id,company);
    const [producerRows]=await sequelize.query(`SELECT c.*,u.correo_electronico FROM personas.caficultores c
      JOIN acceso.usuarios_sistema u ON u.id=c.usuario_id WHERE c.id=:id`,{transaction,replacements:{id:pre.caficultor_id}});
    assert.equal(detail.productor.id,pre.caficultor_id);assert.equal(detail.finca.id,pre.finca_id);
    for(const field of ['nombres','apellidos','numero_documento','telefono_movil','correo_electronico','direccion','municipio','departamento'])assert.equal(detail.productor[field],producerRows[0][field],`El detalle debe conservar el dato real: ${field}`);
    assert.equal(detail.productor.hash_contrasena,undefined,'No se exponen credenciales de la cuenta');
    await assert.rejects(workflow.asignarLaboratorio(pre.id, profile.laboratorio_id, company), (e) => e.statusCode === 422);
    await service.asignarTecnico(pre.id, profile.tecnico_id, company);
    await new InspeccionService(new InspeccionRepository()).create({preoferta_id:pre.id,asistente_tecnico_id:profile.tecnico_id,
      fecha_visita:new Date(),estibas_madera_presentes:decision!=='PUBLICAR',lugar_limpio_ventilado:true,empaque_bolsa_hermetica:true,
      humedad_pergamino_porcentaje:10.5,codigo_precinto_muestra_comercial:`PUSH-TEST-${randomUUID()}`,
      fotos_evidencia:[],resultado_inspeccion:decision==='PUBLICAR'?'SUBSANABLE':'CONFORME',
      observaciones_tecnicas:decision==='PUBLICAR'?'Instalar estibas para separar los sacos del suelo':null},{transaction});
    const audited=await workflow.detalleEmpresa(pre.id,company);
    assert.equal(audited.inspeccion.estibas_madera_presentes,decision!=='PUBLICAR');
    assert.equal(audited.inspeccion.resultado_inspeccion,decision==='PUBLICAR'?'SUBSANABLE':'CONFORME');
    const companyReport=await workflow.resultadosEmpresa(pre.id,company);
    assert.deepEqual(companyReport.inspeccion,audited.inspeccion,'La empresa conserva los hallazgos antes de tomar su decisión');
    assert.equal((await workflow.snapshots([pre.id], transaction))[0].puede_asignar_laboratorio, true);
    await workflow.asignarLaboratorio(pre.id, profile.laboratorio_id, company);
    assert.match((await workflow.snapshots([pre.id], transaction))[0].estado_flujo, /Laboratorio asignado/);
    await assert.rejects(workflow.decidir(pre.id, { decision, precio_kg_cop: 48000, empaque_kg: 70 }, company), (e) => e.statusCode === 422);
    await assert.rejects(workflow.registrarAnalisis(pre.id, {}, laboratory), (e) => e.statusCode === 422);
    const analysis = await workflow.registrarAnalisis(pre.id, { analista_nombre: 'Verificación de flujo',
      peso_muestra_analizada_gramos: 350, humedad_porcentaje: 10.8, densidad_g_l: 700,
      actividad_agua_aw: 0.6, factor_rendimiento: 88, es_conforme: true,
      malla_18_porcentaje: 60, malla_17_porcentaje: 40,
      detalleAnalisisFisico: { peso_total: 1000, almendra: 280, almendra_sana: 270,
        negro: 2.5, malla_18_g: 162, malla_17_g: 108,base_granulometria:'ALMENDRA_SANA' } }, laboratory);
    assert.equal(analysis.preoferta_id, pre.id);
    const [weightFlow] = await workflow.snapshots([pre.id], transaction);
    assert.equal(weightFlow.origen_peso_configuracion, 'LABORATORIO');
    assert.equal(weightFlow.cantidad_kg_configurada, Math.floor((Number(pre.cantidad_kg) * 70 / 88 + 1e-9) * 100) / 100);
    const reloaded = await EvaluacionFisica.findByPk(analysis.id, { transaction });
    assert.equal(reloaded.detalle_analisis_fisico.almendra_sana, 270);
    assert.equal(reloaded.detalle_analisis_fisico.negro, 2.5);
    assert.equal(Number(reloaded.malla_18_porcentaje), 60);
    assert.match((await workflow.snapshots([pre.id], transaction))[0].estado_flujo, /Pendiente de catadores/);
    const reunionInput = { titulo: 'Verificación de flujo', fecha_sesion: new Date().toISOString(),
      muestras: [analysis.id], catador_ids: tasters.map(t => t.id) };
    const labActor = { id: profile.laboratorio_usuario, rol_principal: 'LABORATORIO' };
    await assert.rejects(reuniones.createForUser({ ...reunionInput, muestras: [randomUUID()] }, labActor), e => e.statusCode === 409);
    const session = await reuniones.createForUser(reunionInput, labActor);
    assert.deepEqual((await workflow.snapshots([pre.id], transaction))[0].catador_ids.sort(), tasters.map(t => t.id).sort());
    await assert.rejects(reuniones.createForUser(reunionInput, labActor), e => e.statusCode === 409);
    for (let index = 0; index < tasters.length; index++) {
      const before = (await workflow.snapshots([pre.id], transaction))[0];
      assert.equal(before.puede_decidir, false);
      await assert.rejects(workflow.decidir(pre.id, { decision, precio_kg_cop: 48000, empaque_kg: 70 }, company), (e) => e.statusCode === 422);
      const detail = groupedDetail(createGroups().map((g) => ({ ...g, confirmadas: [0, 1, 2, 3, 4, 5, 6, 7, 8] })), 'Resultado de prueba');
      await reuniones.registrarResultado(session.id, session.muestras[0].id, { puntuacion_catador: 77.78,
        conclusion_catador: 'Resultado de prueba', detalle_evaluacion: detail },
      { rol_principal: 'CATADOR', id: tasters[index].usuario_id });
    }
    const completed = (await workflow.snapshots([pre.id], transaction))[0];
    assert.equal(completed.puede_decidir, true);
    assert.equal(completed.catadores_completados, tasters.length);
    const saved = await Hoja.findOne({ where: { sesion_id: session.id, catador_id: tasters[0].id }, transaction });
    assert.equal(saved.detalle_evaluacion.grupos.length, 1);
    assert.equal(saved.detalle_evaluacion.tazas_por_grupo, 5);
    assert.equal(saved.detalle_evaluacion.grupos[0].cantidad_tazas, 5);
    const result = await workflow.decidir(pre.id, { decision, precio_kg_cop: 48000, empaque_kg: 70, motivo: 'Prueba transaccional' }, company);
    assert.equal(result.id, pre.id);
    assert.equal(result.estado, decision === 'PUBLICAR' ? 'OFERTA_PUBLICADA' : 'RECHAZADA_CALIDAD');
    if(decision==='PUBLICAR'){
      const [commercial]=await sequelize.query('SELECT * FROM cosechas.ofertas_publicadas WHERE preoferta_id=:id',{replacements:{id:pre.id},transaction});
      assert.equal(Number(commercial[0].precio_kg_cop),48000);
      assert.equal(Number(commercial[0].precio_kg_usd),12);
      assert.equal(Number(commercial[0].trm_cop),4000);
      assert.equal(commercial[0].fecha_trm,'2026-12-09');
      assert.equal(commercial[0].empaque_kg,70);
      assert.equal(Number(commercial[0].cantidad_kg_configurada), weightFlow.cantidad_kg_configurada);
      const [push]=await sequelize.query(`SELECT q.usuario_id,q.payload->>'title' AS title,q.evento
        FROM acceso.cola_web_push q WHERE q.endpoint LIKE :prefix AND q.payload->>'body' LIKE :code`,{
        transaction,replacements:{prefix:pushPrefix+'%',code:'%'+pre.codigo_preoferta}});
      for(const [title,uid] of [['Preoferta asignada',profile.tecnico_usuario],['Muestra asignada',profile.laboratorio_usuario],
        ['Inspección registrada',profile.empresa_usuario],['Análisis físico disponible',profile.empresa_usuario],['Resultados completos',profile.empresa_usuario],
        ['Oferta de café publicada',profile.productor_usuario]]) {
        if(uid)assert.ok(push.some(item=>item.title===title && item.usuario_id===uid),`Falta Web Push: ${title}`);
      }
      for(const taster of tasters)assert.equal(push.filter(item=>item.title==='Catación asignada' && item.usuario_id===taster.usuario_id).length,1,'Reasignar no duplica el aviso');
      const job=push.find(item=>item.title==='Oferta de café publicada');
      let delivered=0;
      const testPush=new WebPushService(sequelize,{setVapidDetails(){},sendNotification:async()=>{delivered++;}});
      assert.equal(await testPush.sendOne(undefined,job.evento),false,'Una conexión externa no ve avisos sin confirmar');
      assert.equal(delivered,0,'Nunca se envía una notificación antes de confirmar la operación');
      await testPush.sendOne(transaction,job.evento);
      assert.equal(delivered,1,'La prueba verifica la entrega con transporte controlado, sin enviar avisos reales');
    }
    await assert.rejects(workflow.decidir(pre.id, { decision, precio_kg_cop: 48000, empaque_kg: 70 }, company), (e) => e.statusCode === 422);
  }
  console.log(`OK: flujo AT → laboratorio → análisis físico → ${tasters.length} catador(es) → publicar/no publicar; Web Push encolado por destinatario y sin duplicados. Registros de prueba revertidos.`);
} catch (error) {
  console.error('Falló la verificación:', error.original?.code || error.code || error.name, error.message);
  process.exitCode = 1;
} finally {
  if (transaction) await transaction.rollback();
  sequelize.transaction = originalTransaction;
  await sequelize.close();
}
