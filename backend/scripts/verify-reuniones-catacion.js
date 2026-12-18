import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {sequelize} from '../config/database.js';
import '../modules/index.js';
import Preoferta from '../modules/preofertas/Preoferta.js';
import EvaluacionFisica from '../modules/evaluaciones_fisicas/EvaluacionFisica.js';
import ReunionService from '../modules/sesiones_catacion/services/SesionCatacionService.js';
import Workflow from '../modules/preofertas/services/PreofertaWorkflowService.js';
import Precinto from '../modules/inventario_precintos_qr/InventarioPrecintoQr.js';
import Saco from '../modules/sacos_cafe/SacoCafe.js';
import TrazabilidadRepository from '../modules/trazabilidad_escaneos/repository/TrazabilidadEscaneoRepository.js';
import {createGroups,groupedDetail} from '../../frontend/src/features/catador/lib/groupedCupping.js';

const originalQuery=sequelize.query.bind(sequelize),originalTransaction=sequelize.transaction.bind(sequelize);
let tx;
try {
 tx=await originalTransaction({logging:false});
 sequelize.query=(sql,options={})=>originalQuery(sql,{...options,transaction:options.transaction||tx,logging:false});
 sequelize.transaction=work=>originalTransaction({transaction:tx,logging:false},work);
 const [[profile]]=await sequelize.query(`SELECT ef.id AS evaluacion_id,p.id AS preoferta_id,l.id AS laboratorio_id,l.empresa_id,l.usuario_id,
  (SELECT t.id FROM personas.asistentes_tecnicos t WHERE t.empresa_id=l.empresa_id AND t.activo=true LIMIT 1) AS asistente_tecnico_id
  FROM calidad.evaluaciones_fisicas ef JOIN cosechas.preofertas p ON p.id=ef.preoferta_id
  JOIN personas.laboratorios l ON l.id=ef.laboratorio_id AND l.activo=true
  WHERE ef.etapa='FASE_1_FINCA_MUESTRA' AND (SELECT count(*) FROM personas.catadores c WHERE c.laboratorio_id=l.id AND c.activo=true)>=2
  LIMIT 1`);
 assert.ok(profile,'Se requiere un laboratorio con análisis físico y dos catadores activos');
 const [tasters]=await sequelize.query('SELECT id,usuario_id FROM personas.catadores WHERE laboratorio_id=:lab AND activo=true ORDER BY id LIMIT 3',
  {replacements:{lab:profile.laboratorio_id}});
 const basePre=(await Preoferta.findByPk(profile.preoferta_id)).toJSON(),baseEf=(await EvaluacionFisica.findByPk(profile.evaluacion_id)).toJSON();
 const preofertas=[],fisicos=[];
 for(let i=0;i<2;i++) {
  const pre=await Preoferta.create({...basePre,id:randomUUID(),codigo_preoferta:'RC-'+randomUUID().slice(0,12),estado:'PENDIENTE_EVALUACION_LAB',
   empresa_aliada_asignada_id:profile.empresa_id,asistente_tecnico_id:profile.asistente_tecnico_id,laboratorio_asignado_id:profile.laboratorio_id,fecha_creacion:new Date()});
  const ef=await EvaluacionFisica.create({...baseEf,id:randomUUID(),preoferta_id:pre.id,codigo_analisis:'RC-'+randomUUID().slice(0,18),fecha_creacion:new Date()});
  preofertas.push(pre);fisicos.push(ef);
 }
 const service=new ReunionService(),actor={id:profile.usuario_id,rol_principal:'LABORATORIO'};
 const disponibles=await service.disponibles(actor);
 assert.ok(fisicos.every(ef=>disponibles.some(m=>m.evaluacion_fisica_id===ef.id)),'El laboratorio puede seleccionar ambas muestras disponibles');
 const payload={titulo:'Verificación reversible de reunión',objetivo:'Dos preofertas, cinco tazas por muestra',fecha_sesion:new Date(Date.now()-1000).toISOString(),
  muestras:fisicos.map(e=>e.id),catador_ids:tasters.slice(0,2).map(c=>c.id)};
 const reunion=await service.createForUser({...payload,laboratorio_id:randomUUID(),empresa_creadora_id:randomUUID()},actor);
 assert.equal(reunion.laboratorio_id,profile.laboratorio_id);assert.equal(reunion.muestras.length,2);
 assert.ok(reunion.muestras.every(m=>m.cantidad_tazas===5&&m.catadores_total===2&&m.catadores_completados===0));
 assert.equal(new Set(reunion.muestras.map(m=>m.preoferta_id)).size,2);
 await assert.rejects(service.createForUser(payload,actor),e=>e.statusCode===409);
 const [a,b]=reunion.muestras;
 const answer=value=>{
  const groups=createGroups();groups[0].confirmadas=[0,1,2,3,4,5,6,7,8];
  for(const key of ['afectivaFragancia','afectivaAroma','afectivoSabor','afectivoSaborResidual','afectivoAcidez','afectivoDulzor','afectivoBoca','afectivoGlobal'])groups[0].respuestas[key]=value;
  const detail=groupedDetail(groups);return {puntuacion_catador:detail.grupos[0].puntuacion,detalle_evaluacion:detail,conclusion_catador:'Evaluación de prueba'};
 };
 const catador=index=>({id:tasters[index].usuario_id,rol_principal:'CATADOR'});
 await service.registrarResultado(reunion.id,a.id,answer(7),catador(0));
 let flow=(await new Workflow().snapshots(preofertas.map(p=>p.id)));
 assert.equal(flow.find(f=>f.id===preofertas[0].id).catadores_completados,1);
 assert.equal(flow.find(f=>f.id===preofertas[1].id).catadores_completados,0);
 let own=await service.getById(reunion.id,catador(0));
 assert.equal(own.muestras.find(m=>m.id===a.id).estado,'Completada');
 assert.equal(own.muestras.find(m=>m.id===b.id).estado,'En Proceso');
 await assert.rejects(service.registrarResultado(reunion.id,a.id,answer(9),catador(0)),e=>e.statusCode===409);
 await assert.rejects(service.registrarResultado(reunion.id,randomUUID(),answer(9),catador(0)),e=>e.statusCode===404);
 if(tasters[2])await assert.rejects(service.registrarResultado(reunion.id,b.id,answer(9),catador(2)),e=>e.statusCode===403);
 await service.registrarResultado(reunion.id,b.id,answer(4),catador(0));
 await service.registrarResultado(reunion.id,a.id,answer(8),catador(1));
 flow=await new Workflow().snapshots(preofertas.map(p=>p.id));
 assert.equal(flow.find(f=>f.id===preofertas[0].id).puede_decidir,true);
 assert.equal(flow.find(f=>f.id===preofertas[1].id).puede_decidir,false);
 await service.registrarResultado(reunion.id,b.id,answer(5),catador(1));
 const final=await service.getById(reunion.id,actor);
 assert.equal(final.muestras_completadas,2);
 assert.ok(Math.abs(final.muestras.find(m=>m.id===a.id).puntuacion_sca_global-83.335)<0.001);
 assert.ok(Math.abs(final.muestras.find(m=>m.id===b.id).puntuacion_sca_global-50)<0.001);
 const token=randomUUID();
 const seal=await Precinto.create({empresa_id:profile.empresa_id,asistente_tecnico_id:profile.asistente_tecnico_id,
  codigo_lote_fabricacion:'RC-TEST',codigo_suncho_precinto:'PX-'+randomUUID(),token_qr_externo:token,token_qr_interno:randomUUID(),
  url_publica_trazabilidad:'https://example.test/trazabilidad/'+token,tipo_precinto:'SACO',estado:'EN_CUSTODIA_TECNICO'});
 await Saco.create({preoferta_id:preofertas[0].id,precinto_id:seal.id,asistente_tecnico_vinculo_id:profile.asistente_tecnico_id,numero_saco_consecutivo:1,peso_neto_kg:70,estado_saco:'SELLADO_EN_FINCA'});
 await seal.update({estado:'VINCULADO_A_SACO'});
 const publicResult=await new TrazabilidadRepository().consultarFichaPublica(token);
 assert.equal(publicResult.laboratorio.catacion.estado,'COMPLETA');
 assert.ok(Math.abs(publicResult.laboratorio.catacion.puntaje_sca-83.335)<0.001);
 await assert.rejects(originalTransaction({transaction:tx,logging:false},async nested=>{
  await originalQuery('UPDATE calidad.hojas_catacion_cva SET puntuacion_catador_individual=99 WHERE muestra_sesion_id=:id',
   {replacements:{id:a.id},transaction:nested,logging:false});
 }),/finalizada/);
 console.log('Verificado: una reunión, dos preofertas, panel común, cinco tazas por muestra, resultados independientes, entrega única, permisos y SCA público correcto. Todo se revierte.');
} catch(error){console.error('Error de verificación:',error.original?.message||error.message);process.exitCode=1;}
finally {sequelize.transaction=originalTransaction;sequelize.query=originalQuery;if(tx&&!tx.finished)await tx.rollback();await sequelize.close();}
