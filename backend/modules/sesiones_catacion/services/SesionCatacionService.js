import {randomUUID} from 'node:crypto';
import {sequelize} from '../../../config/database.js';
import {errorReunion,validarIdReunion,reunionInput} from '../reunionInput.js';
import {validateGroupedDetail} from '../../hojas_catacion_cva/groupedDetail.js';
import webPushService from '../../../services/WebPushService.js';

export default class SesionCatacionService {
 constructor(_repository,db=sequelize){this.db=db;}
 async rows(sql,replacements={},transaction){return (await this.db.query(sql,{replacements,transaction,logging:false}))[0];}
 async perfil(actor,tx){
  const role=actor?.rol_principal,id=actor?.id;
  if(!id)throw errorReunion('Se requiere una sesión autenticada',403);
  if(role==='ADMINISTRADOR')return {role,usuario:id};
  let sql;
  if(role==='LABORATORIO')sql='SELECT l.id AS laboratorio_id,l.empresa_id FROM personas.laboratorios l WHERE l.usuario_id=:id AND l.activo=true';
  if(role==='CATADOR')sql='SELECT c.id AS catador_id,c.laboratorio_id,l.empresa_id FROM personas.catadores c JOIN personas.laboratorios l ON l.id=c.laboratorio_id AND l.activo=true WHERE c.usuario_id=:id AND c.activo=true';
  if(role==='EMPRESA_EXPORTADORA')sql='SELECT e.id AS empresa_id FROM personas.empresas_exportadoras e WHERE e.usuario_id=:id';
  if(role==='CAFICULTOR')sql='SELECT c.id AS caficultor_id,c.empresa_exportadora_id AS empresa_id FROM personas.caficultores c WHERE c.usuario_id=:id';
  if(!sql)throw errorReunion('No tienes acceso a reuniones de catación',403);
  const [profile]=await this.rows(sql+(tx?' FOR SHARE':''),{id},tx);
  if(!profile)throw errorReunion('No existe un perfil activo para esta cuenta',403);
  return {...profile,role,usuario:id};
 }
 alcance(profile){
  if(profile.role==='ADMINISTRADOR')return 'true';
  if(profile.role==='EMPRESA_EXPORTADORA')return 's.empresa_creadora_id=:empresa';
  if(profile.role==='CAFICULTOR')return 'EXISTS(SELECT 1 FROM calidad.muestras_sesion_catacion mm JOIN calidad.evaluaciones_fisicas ee ON ee.id=mm.evaluacion_fisica_id JOIN cosechas.preofertas pp ON pp.id=ee.preoferta_id WHERE mm.sesion_id=s.id AND pp.caficultor_id=:caficultor)';
  if(profile.role==='CATADOR')return 's.laboratorio_id=:lab AND EXISTS(SELECT 1 FROM calidad.asignaciones_sesiones_catacion a WHERE a.sesion_id=s.id AND a.catador_id=:catador)';
  return 's.laboratorio_id=:lab';
 }
 params(profile){return {empresa:profile.empresa_id||null,lab:profile.laboratorio_id||null,catador:profile.catador_id||null,caficultor:profile.caficultor_id||null};}
 async disponibles(actor){
  const p=await this.perfil(actor);if(p.role!=='LABORATORIO')throw errorReunion('Solo el laboratorio puede seleccionar muestras',403);
  return this.rows(`SELECT ef.id AS evaluacion_fisica_id,ef.codigo_analisis,ef.preoferta_id,p.codigo_preoferta,v.nombre AS variedad,f.nombre_finca
   FROM calidad.evaluaciones_fisicas ef JOIN cosechas.preofertas p ON p.id=ef.preoferta_id
   JOIN personas.caficultores c ON c.id=p.caficultor_id
   LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id LEFT JOIN agronomia.fincas f ON f.id=p.finca_id
   WHERE ef.laboratorio_id=:lab AND p.laboratorio_asignado_id=:lab AND ef.etapa='FASE_1_FINCA_MUESTRA'
    AND COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)=:empresa
    AND p.estado IN ('EN_INSPECCION_CAMPO','PENDIENTE_EVALUACION_LAB')
    AND NOT EXISTS(SELECT 1 FROM calidad.muestras_sesion_catacion m WHERE m.evaluacion_fisica_id=ef.id)
    AND NOT EXISTS(SELECT 1 FROM calidad.evaluaciones_fisicas newer WHERE newer.preoferta_id=ef.preoferta_id
      AND newer.laboratorio_id=ef.laboratorio_id AND newer.etapa=ef.etapa AND (newer.fecha_creacion,newer.id)>(ef.fecha_creacion,ef.id))
   ORDER BY p.codigo_preoferta LIMIT 1000`,{lab:p.laboratorio_id,empresa:p.empresa_id});
 }
 async createForUser(input,actor){
  const dto=reunionInput(input);
  return this.db.transaction(async tx=>{
   const p=await this.perfil(actor,tx);if(p.role!=='LABORATORIO')throw errorReunion('El laboratorio debe crear la reunión',403);
   const samples=await this.rows(`SELECT ef.id,p.id AS preoferta_id,p.estado,p.laboratorio_asignado_id,
    COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id) AS empresa_id FROM calidad.evaluaciones_fisicas ef
    JOIN cosechas.preofertas p ON p.id=ef.preoferta_id JOIN personas.caficultores c ON c.id=p.caficultor_id
    WHERE ef.id IN (:ids) AND ef.laboratorio_id=:lab AND ef.etapa='FASE_1_FINCA_MUESTRA'
    ORDER BY p.id,ef.id FOR UPDATE OF p,ef`,{ids:dto.muestras,lab:p.laboratorio_id},tx);
   if(samples.length!==dto.muestras.length||new Set(samples.map(s=>s.preoferta_id)).size!==samples.length
    ||samples.some(s=>s.empresa_id!==p.empresa_id||s.laboratorio_asignado_id!==p.laboratorio_id||!['EN_INSPECCION_CAMPO','PENDIENTE_EVALUACION_LAB'].includes(s.estado)))throw errorReunion('Selecciona muestras vigentes de distintas preofertas asignadas a tu laboratorio',409);
   const valid=await this.disponiblesEnTransaccion(p,tx);
   if(dto.muestras.some(id=>!valid.includes(id)))throw errorReunion('Alguna muestra ya pertenece a otra reunión o ya no es el análisis vigente',409);
   const panel=await this.rows('SELECT id FROM personas.catadores WHERE id IN (:ids) AND laboratorio_id=:lab AND activo=true FOR SHARE',{ids:dto.catador_ids,lab:p.laboratorio_id},tx);
   if(panel.length!==dto.catador_ids.length)throw errorReunion('Todos los catadores deben estar activos en tu laboratorio');
   const id=randomUUID(),codigo='RC-'+randomUUID().replaceAll('-','').slice(0,24);
   await this.rows(`INSERT INTO calidad.sesiones_catacion(id,codigo_sesion,titulo,objetivo,laboratorio_id,empresa_creadora_id,creado_por,total_muestras,fecha_sesion)
    VALUES(:id,:codigo,:titulo,:objetivo,:lab,:empresa,:usuario,:total,:fecha)`,{id,codigo,titulo:dto.titulo,objetivo:dto.objetivo||'Evaluación de muestras de café',lab:p.laboratorio_id,empresa:p.empresa_id,usuario:actor.id,total:samples.length,fecha:dto.fecha_sesion},tx);
   for(const catador of dto.catador_ids)await this.rows('INSERT INTO calidad.asignaciones_sesiones_catacion(sesion_id,catador_id) VALUES(:id,:catador)',{id,catador},tx);
   for(const [index,evaluacion] of dto.muestras.entries()){
    await this.rows('INSERT INTO calidad.muestras_sesion_catacion(sesion_id,evaluacion_fisica_id,numero_muestra,cantidad_tazas) VALUES(:id,:evaluacion,:numero,5)',{id,evaluacion,numero:index+1},tx);
    const sample=samples.find(s=>s.id===evaluacion);
    await webPushService.enqueue('CATADOR',sample.preoferta_id,{transaction:tx,targetIds:dto.catador_ids,eventKey:'reunion:'+id+':'+evaluacion});
   }
   return this.detalleConPerfil(id,p,tx);
  });
 }
 async disponiblesEnTransaccion(p,tx){
  const rows=await this.rows(`SELECT ef.id FROM calidad.evaluaciones_fisicas ef WHERE ef.laboratorio_id=:lab AND ef.etapa='FASE_1_FINCA_MUESTRA'
   AND NOT EXISTS(SELECT 1 FROM calidad.muestras_sesion_catacion m WHERE m.evaluacion_fisica_id=ef.id)
   AND NOT EXISTS(SELECT 1 FROM calidad.evaluaciones_fisicas newer WHERE newer.preoferta_id=ef.preoferta_id AND newer.laboratorio_id=ef.laboratorio_id
    AND newer.etapa=ef.etapa AND (newer.fecha_creacion,newer.id)>(ef.fecha_creacion,ef.id))`,{lab:p.laboratorio_id},tx);
  return rows.map(r=>r.id);
 }
 async detalleConPerfil(id,profile,tx){
  validarIdReunion(id);
  const [s]=await this.rows(`SELECT s.*,l.nombre_laboratorio AS laboratorio FROM calidad.sesiones_catacion s
   JOIN personas.laboratorios l ON l.id=s.laboratorio_id WHERE s.id=:id AND ${this.alcance(profile)}`,{id,...this.params(profile)},tx);
  if(!s)throw errorReunion('Esta reunión no está asignada a tu cuenta',404);
  const panel=await this.rows(`SELECT a.catador_id,concat_ws(' ',c.nombres,c.apellidos) AS nombre,a.estado
   FROM calidad.asignaciones_sesiones_catacion a JOIN personas.catadores c ON c.id=a.catador_id
   WHERE a.sesion_id=:id ${profile.role==='CATADOR'?'AND a.catador_id=:catador':''} ORDER BY c.nombres,c.apellidos`,{id,catador:profile.catador_id||null},tx);
  const samples=await this.rows(`SELECT m.*,ef.preoferta_id,p.codigo_preoferta,v.nombre AS variedad,f.nombre_finca
   FROM calidad.muestras_sesion_catacion m JOIN calidad.evaluaciones_fisicas ef ON ef.id=m.evaluacion_fisica_id
   JOIN cosechas.preofertas p ON p.id=ef.preoferta_id LEFT JOIN agronomia.variedades_cafe v ON v.id=p.variedad_id
   LEFT JOIN agronomia.fincas f ON f.id=p.finca_id WHERE m.sesion_id=:id ${profile.role==='CAFICULTOR'?'AND p.caficultor_id=:caficultor':''} ORDER BY m.numero_muestra`,{id,caficultor:profile.caficultor_id||null},tx);
  const sheets=await this.rows(`SELECT id,muestra_sesion_id,catador_id,puntuacion_catador_individual,detalle_evaluacion,conclusion_catador,fecha_catacion
   FROM calidad.hojas_catacion_cva WHERE sesion_id=:id ${profile.role==='CATADOR'?'AND catador_id=:catador':''}`,{id,catador:profile.catador_id||null},tx);
  const muestras=samples.map(m=>{
   const hojas=sheets.filter(h=>h.muestra_sesion_id===m.id&&h.puntuacion_catador_individual!=null);
   const propia=profile.catador_id?hojas.find(h=>h.catador_id===profile.catador_id):null;
   const completo=panel.length>0&&hojas.length===panel.length;
   return {...m,puntuacion_sca_global:profile.role!=='CATADOR'&&completo?hojas.reduce((sum,h)=>sum+Number(h.puntuacion_catador_individual),0)/hojas.length:null,
    ...(profile.role==='CATADOR'?{mi_puntuacion:propia?.puntuacion_catador_individual??null,mi_hoja_id:propia?.id??null,
     detalle_evaluacion:propia?.detalle_evaluacion??null,conclusion_catador:propia?.conclusion_catador??null,fecha_catacion:propia?.fecha_catacion??null}:{}),
    catadores_total:panel.length,catadores_completados:hojas.length,estado:completo?'Completada':'En Proceso'};
  });
  const completadas=muestras.filter(m=>m.estado==='Completada').length;
  return {...s,catadores:panel,muestras,muestras_completadas:completadas,estado:completadas===muestras.length?'Completada':'En Proceso'};
 }
 async getAllForUser(query,actor){
  const p=await this.perfil(actor),page=Math.max(1,Number.parseInt(query.page)||1),limit=Math.min(100,Math.max(1,Number.parseInt(query.limit)||100));
  const params=this.params(p);
  const [[count],ids]=await Promise.all([this.rows(`SELECT count(*)::integer AS total FROM calidad.sesiones_catacion s WHERE ${this.alcance(p)}`,params),
   this.rows(`SELECT s.id FROM calidad.sesiones_catacion s WHERE ${this.alcance(p)} ORDER BY s.fecha_sesion DESC,s.id LIMIT :limit OFFSET :offset`,{...params,limit,offset:(page-1)*limit})]);
  const data=[];for(const row of ids)data.push(await this.detalleConPerfil(row.id,p));
  return {data,meta:{page,limit,totalRecords:count.total,totalPages:Math.max(1,Math.ceil(count.total/limit))}};
 }
 async getById(id,actor){return this.detalleConPerfil(id,await this.perfil(actor));}
 async getHojas(query,actor){
  const p=await this.perfil(actor),params=this.params(p),conditions=[this.alcance(p)];
  if(p.catador_id){conditions.push('h.catador_id=:catador');}
  if(p.caficultor_id){conditions.push('EXISTS(SELECT 1 FROM calidad.muestras_sesion_catacion mm JOIN calidad.evaluaciones_fisicas ee ON ee.id=mm.evaluacion_fisica_id JOIN cosechas.preofertas pp ON pp.id=ee.preoferta_id WHERE mm.id=h.muestra_sesion_id AND pp.caficultor_id=:caficultor)');}
  if(query.id){validarIdReunion(query.id);conditions.push('h.id=:hoja');params.hoja=query.id;}
  if(query.sesion_id){validarIdReunion(query.sesion_id);conditions.push('h.sesion_id=:sesion');params.sesion=query.sesion_id;}
  const page=Math.max(1,Number.parseInt(query.page)||1),limit=Math.min(100,Math.max(1,Number.parseInt(query.limit)||100));
  const where=conditions.join(' AND ');
  const [count]=await this.rows(`SELECT count(*)::integer AS total FROM calidad.hojas_catacion_cva h
    JOIN calidad.sesiones_catacion s ON s.id=h.sesion_id WHERE ${where}`,params);
  const data=await this.rows(`SELECT h.id,h.sesion_id,h.muestra_sesion_id,h.numero_muestra,h.catador_id,h.puntuacion_catador_individual,
    h.conclusion_catador,h.detalle_evaluacion,h.fecha_catacion,m.evaluacion_fisica_id
    FROM calidad.hojas_catacion_cva h JOIN calidad.sesiones_catacion s ON s.id=h.sesion_id
    JOIN calidad.muestras_sesion_catacion m ON m.id=h.muestra_sesion_id WHERE ${where}
    ORDER BY h.fecha_catacion DESC,h.id LIMIT :limit OFFSET :offset`,{...params,limit,offset:(page-1)*limit});
  return {data,meta:{page,limit,totalRecords:count.total,totalPages:Math.max(1,Math.ceil(count.total/limit))}};
 }
 async sampleDto(id,muestraId,actor,tx){
  const reunion=await this.detalleConPerfil(id,await this.perfil(actor,tx),tx);
  const muestra=reunion.muestras.find(m=>m.id===muestraId);if(!muestra)throw errorReunion('La muestra no pertenece a esta reunión',404);
  return {...reunion,...muestra,id:muestra.id,sesion_id:reunion.id,reunion_titulo:reunion.titulo,codigo_sesion:reunion.codigo_sesion+'-M'+muestra.numero_muestra,total_muestras:1,unido:true};
 }
 async registrarResultado(id,muestraId,input,actor){
  validarIdReunion(id);validarIdReunion(muestraId);validateGroupedDetail(input?.detalle_evaluacion);
  const {puntuacion_catador,conclusion_catador,detalle_evaluacion}=input;
  const score=Number(puntuacion_catador);
  if(!Number.isFinite(score)||puntuacion_catador==null||puntuacion_catador===''||score<0||score>100||typeof conclusion_catador!=='string'||conclusion_catador.length>4000)throw errorReunion('Revisa el puntaje y la conclusión de la muestra');
  if(Math.abs(score-detalle_evaluacion.grupos[0].puntuacion)>0.011)throw errorReunion('El puntaje debe coincidir con la hoja de la muestra');
  return this.db.transaction(async tx=>{
   const p=await this.perfil(actor,tx);if(p.role!=='CATADOR')throw errorReunion('Solo un catador asignado puede enviar su hoja',403);
   const [ref]=await this.rows(`SELECT m.sesion_id,m.numero_muestra,ef.preoferta_id FROM calidad.muestras_sesion_catacion m
    JOIN calidad.evaluaciones_fisicas ef ON ef.id=m.evaluacion_fisica_id WHERE m.id=:muestra AND m.sesion_id=:id`,{id,muestra:muestraId},tx);
   if(!ref)throw errorReunion('La muestra no pertenece a esta reunión',404);
   const [pre]=await this.rows('SELECT id,estado FROM cosechas.preofertas WHERE id=:id FOR UPDATE',{id:ref.preoferta_id},tx);
   const [s]=await this.rows(`SELECT s.id,s.fecha_sesion FROM calidad.sesiones_catacion s WHERE s.id=:id AND ${this.alcance(p)} FOR UPDATE`,{id,...this.params(p)},tx);
   if(!s)throw errorReunion('No estás asignado al panel de esta reunión',403);
   if(!['EN_INSPECCION_CAMPO','PENDIENTE_EVALUACION_LAB'].includes(pre.estado))throw errorReunion('La preoferta de esta muestra ya no está en evaluación',409);
   if(Date.parse(s.fecha_sesion)>Date.now()+60000)throw errorReunion('La reunión aún no ha comenzado',409);
   const [existing]=await this.rows('SELECT id FROM calidad.hojas_catacion_cva WHERE muestra_sesion_id=:muestra AND catador_id=:catador FOR UPDATE',{muestra:muestraId,catador:p.catador_id},tx);
   if(existing)throw errorReunion('Ya enviaste la hoja de esta muestra; sus resultados son de solo consulta',409);
   const [hoja]=await this.rows(`INSERT INTO calidad.hojas_catacion_cva(sesion_id,muestra_sesion_id,numero_muestra,catador_id,puntuacion_catador_individual,conclusion_catador,detalle_evaluacion,fecha_catacion)
    VALUES(:id,:muestra,:numero,:catador,:score,:conclusion,CAST(:detalle AS jsonb),clock_timestamp()) RETURNING id`,
    {id,muestra:muestraId,numero:ref.numero_muestra,catador:p.catador_id,score,conclusion:conclusion_catador.trim(),detalle:JSON.stringify(detalle_evaluacion)},tx);
   await this.rows(`UPDATE calidad.asignaciones_sesiones_catacion SET estado=CASE WHEN
    (SELECT count(*) FROM calidad.hojas_catacion_cva h WHERE h.sesion_id=:id AND h.catador_id=:catador AND h.puntuacion_catador_individual IS NOT NULL)
    =(SELECT count(*) FROM calidad.muestras_sesion_catacion WHERE sesion_id=:id) THEN 'COMPLETADA' ELSE 'EN_PROCESO' END
    WHERE sesion_id=:id AND catador_id=:catador`,{id,catador:p.catador_id},tx);
   await webPushService.enqueue('CATACION',ref.preoferta_id,{transaction:tx,eventKey:'hoja:'+hoja.id});
   const [completion]=await this.rows(`SELECT (SELECT count(*) FROM calidad.hojas_catacion_cva WHERE muestra_sesion_id=:muestra AND puntuacion_catador_individual IS NOT NULL)
    =(SELECT count(*) FROM calidad.asignaciones_sesiones_catacion WHERE sesion_id=:id) AS completa`,{id,muestra:muestraId},tx);
   if(completion.completa)await webPushService.enqueue('COMPLETA',ref.preoferta_id,{transaction:tx,eventKey:'muestra-completa:'+muestraId});
   return this.sampleDto(id,muestraId,actor,tx);
  });
 }
 async getQrPreview(codigo,actor){
  const p=await this.perfil(actor);const [s]=await this.rows(`SELECT s.id FROM calidad.sesiones_catacion s WHERE s.codigo_sesion=:codigo AND ${this.alcance(p)}`,{codigo,...this.params(p)});
  if(!s)throw errorReunion('Esta reunión no está asignada a tu cuenta',404);
  const detail=await this.detalleConPerfil(s.id,p),sample=detail.muestras.find(m=>m.mi_puntuacion==null)||detail.muestras[0];
  return {...await this.sampleDto(s.id,sample.id,actor),codigo_sesion:codigo};
 }
 async assignFromQr(codigo,actor){return {sesion:await this.getQrPreview(codigo,actor),ya_asignada:true};}
 async createQrPayload(id,actor){const s=await this.getById(id,actor);return {codigo:s.codigo_sesion,payload:s.codigo_sesion,sesion:s};}
}
