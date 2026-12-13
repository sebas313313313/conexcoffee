import { randomUUID, createECDH } from 'node:crypto';
import webpush from 'web-push';
import { sequelize } from '../config/database.js';

const events={
 AT:['Preoferta asignada','Tienes una preoferta para inspeccionar.'],
 LAB:['Muestra asignada','Tienes una preoferta pendiente de análisis físico.'],
 CATADOR:['Catación asignada','Tienes una nueva muestra para catar.'],
 FISICO:['Análisis físico disponible','El laboratorio registró el análisis físico de la preoferta.'],
 INSPECCION:['Inspección registrada','El AT registró la inspección de la preoferta.'],
 CATACION:['Resultado de catación recibido','Un catador terminó su hoja de evaluación.'],
 COMPLETA:['Resultados completos','Todos los catadores terminaron. La empresa ya puede revisar los resultados.'],
 PUBLICACION:['Oferta de café publicada','La empresa publicó una nueva oferta de café.'],
};
export class WebPushService {
 query(sql,options={}){return this.db.query(sql,{...options,logging:false});}
 constructor(db=sequelize,transport=webpush,env=process.env){
  this.db=db;this.transport=transport;this.configured=false;this.running=false;
  try {
   const key=createECDH('prime256v1');key.setPrivateKey(Buffer.from(env.VAPID_PRIVATE_KEY || '','base64url'));
   if(!key.getPublicKey().equals(Buffer.from(env.VAPID_PUBLIC_KEY || '','base64url')) || !/^(mailto:|https:\/\/)/.test(env.VAPID_EMAIL || ''))return;
   transport.setVapidDetails(env.VAPID_EMAIL,env.VAPID_PUBLIC_KEY,env.VAPID_PRIVATE_KEY);
   this.publicKey=env.VAPID_PUBLIC_KEY;this.configured=true;
  }catch{/* La API informa configuración incompleta sin exponer claves. */}
 }

 async enqueue(kind,preofertaId,{transaction,targetIds=[],eventKey=randomUUID()}={}){
  if(!events[kind])throw new Error('Evento Web Push desconocido');
  // Se insertan solo suscripciones existentes y usuarios de la preoferta; nunca datos enviados por el cliente.
  const [title,body]=events[kind];
  await this.query(`WITH contexto AS (
   SELECT p.id,p.codigo_preoferta,c.usuario_id AS productor,e.usuario_id AS empresa,l.usuario_id AS laboratorio
   FROM cosechas.preofertas p JOIN personas.caficultores c ON c.id=p.caficultor_id
   LEFT JOIN personas.empresas_exportadoras e ON e.id=COALESCE(p.empresa_aliada_asignada_id,c.empresa_exportadora_id)
   LEFT JOIN personas.laboratorios l ON l.id=p.laboratorio_asignado_id WHERE p.id=:preofertaId
  ), destinatarios AS (
   SELECT a.usuario_id,'/tecnico/dashboard' AS url FROM personas.asistentes_tecnicos a
    WHERE :kind ='AT' AND a.id IN (:targetIds) AND a.activo=true
   UNION SELECT l.usuario_id,'/laboratorio/dashboard' FROM personas.laboratorios l
    WHERE :kind ='LAB' AND l.id IN (:targetIds) AND l.activo=true
   UNION SELECT c.usuario_id,'/catador/evaluacion' FROM personas.catadores c
    WHERE :kind ='CATADOR' AND c.id IN (:targetIds) AND c.activo=true
   UNION SELECT empresa,'/empresa/pre-ofertas' FROM contexto WHERE :kind IN ('INSPECCION','FISICO','COMPLETA')
   UNION SELECT laboratorio,'/laboratorio/dashboard' FROM contexto WHERE :kind ='CATACION'
   UNION SELECT productor,CASE WHEN :kind ='PUBLICACION' THEN '/caficultor/ofertas' ELSE '/caficultor/pre-ofertas' END
    FROM contexto WHERE :kind IN ('COMPLETA','PUBLICACION')
   UNION SELECT id,'/ofertas' FROM acceso.usuarios_sistema WHERE :kind ='PUBLICACION'
    AND rol_principal='COMPRADOR_INTERNACIONAL' AND esta_activo=true
  ) INSERT INTO acceso.cola_web_push(id,evento,endpoint,usuario_id,payload)
   SELECT gen_random_uuid(),:eventKey,s.endpoint,s.usuario_id,
    jsonb_build_object('title',CAST(:title AS text),'body',CAST(:body AS text)||' '||ctx.codigo_preoferta,
     'url',d.url,'tag',CAST(:eventKey AS text))
   FROM destinatarios d JOIN acceso.usuarios_sistema u ON u.id=d.usuario_id AND u.esta_activo=true
   JOIN acceso.suscripciones_web_push s ON s.usuario_id=u.id CROSS JOIN contexto ctx
   ON CONFLICT(evento,endpoint) DO NOTHING`,{
    replacements:{kind,preofertaId,targetIds:targetIds.length?targetIds:[null],eventKey,title,body},transaction,
   });
 }

 async sendOne(transaction,eventKey=null){
  const [rows]=await this.query(`SELECT q.*,s.p256dh,s.auth FROM acceso.cola_web_push q
   JOIN acceso.suscripciones_web_push s ON s.endpoint=q.endpoint AND s.usuario_id=q.usuario_id
   JOIN acceso.usuarios_sistema u ON u.id=q.usuario_id AND u.esta_activo=true
   WHERE q.enviado_en IS NULL AND q.agotado=false AND q.proximo_intento<=now()
   ${eventKey?'AND q.evento=:eventKey':''} ORDER BY q.proximo_intento,q.id LIMIT 1 FOR UPDATE OF q SKIP LOCKED`,{transaction,replacements:{eventKey}});
  const job=rows[0];if(!job)return false;
  try {
   await this.transport.sendNotification({endpoint:job.endpoint,keys:{p256dh:job.p256dh,auth:job.auth}},JSON.stringify(job.payload),{TTL:86400,timeout:8000});
   await this.query('UPDATE acceso.cola_web_push SET enviado_en=now(),intentos=intentos+1 WHERE id=:id',{transaction,replacements:{id:job.id}});
  }catch(error){
   if([404,410].includes(error.statusCode)){
    await this.query('DELETE FROM acceso.suscripciones_web_push WHERE endpoint=:endpoint AND usuario_id=:uid',{transaction,replacements:{endpoint:job.endpoint,uid:job.usuario_id}});
   }else{
    const attempts=job.intentos+1;
    await this.query(`UPDATE acceso.cola_web_push SET intentos=:attempts,agotado=:exhausted,
     proximo_intento=now()+CAST(:delay AS integer)*interval '1 second' WHERE id=:id`,
    {transaction,replacements:{id:job.id,attempts,exhausted:attempts>=8,delay:Math.min(3600,30*2**job.intentos)}});
   }
  }
  return true;
 }

 async queueTest(userId,endpoint){
  const eventKey=`test:${randomUUID()}`;
  const [rows]=await this.query(`INSERT INTO acceso.cola_web_push(id,evento,endpoint,usuario_id,payload)
   SELECT gen_random_uuid(),:eventKey,endpoint,usuario_id,CAST(:payload AS jsonb)
   FROM acceso.suscripciones_web_push WHERE usuario_id=:userId AND endpoint=:endpoint RETURNING id`,{
    replacements:{eventKey,userId,endpoint,payload:JSON.stringify({title:'ConexCoffee',body:'Las notificaciones de este navegador están activas.',url:'/',tag:eventKey})},logging:false,
   });
  return rows.length;
 }

 async drain(){
  if(this.running || !this.configured)return;
  this.running=true;
  try {
   await this.query(`DELETE FROM acceso.cola_web_push WHERE fecha_creacion<now()-interval '7 days'
    OR (enviado_en IS NULL AND fecha_creacion<now()-interval '1 day')`);
   for(let n=0;n<20;n++){if(!await this.db.transaction(transaction=>this.sendOne(transaction)))break;}
  }
  catch(error){console.warn('No se pudo procesar la cola Web Push:',error.original?.code || error.name);}
  finally{this.running=false;}
 }
 start(){
  if(this.timer)return;
  if(!this.configured){console.warn('Web Push requiere claves VAPID válidas.');return;}
  void this.drain();this.timer=setInterval(()=>void this.drain(),15000);this.timer.unref();
 }
}
export default new WebPushService();
