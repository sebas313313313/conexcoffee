import { Router } from 'express';
import { ECDH } from 'node:crypto';
import checkAuth from '../middleware/checkAuth.js';
import { DomainError } from '../utils/DomainError.js';
import { ERROR_CATALOG } from '../utils/errorCatalog.js';
import webPushService from '../services/WebPushService.js';

const invalid=message=>new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,message,null,422);
const respond=(res,data)=>res.json({status:'success',data,meta:null,error:null});
const handle=operation=>async(req,res,next)=>{try{await operation(req,res);}catch(error){next(error);}};
export function validSubscription(subscription){
 try {
  const url=new URL(subscription?.endpoint);
  const {p256dh,auth}=subscription.keys || {};
  if(url.protocol!=='https:' || url.username || url.password || url.hash || subscription.endpoint.length>2048
   || typeof p256dh!=='string' || typeof auth!=='string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]+={0,2}$/.test(auth))return false;
  const publicKey=Buffer.from(p256dh,'base64url');
  return publicKey.length===65 && publicKey[0]===4 && Buffer.from(auth,'base64url').length===16
   && ECDH.convertKey(publicKey,'prime256v1').length===65;
 }catch{return false;}
}

export function createWebPushRouter(auth=checkAuth,service=webPushService){
 const router=Router(),db=service.db;
 router.use(auth,(_req,_res,next)=>service.configured?next():next(new DomainError(ERROR_CATALOG.VALIDATION_ERROR.code,'Web Push no está configurado en el servidor',null,503)));
 router.get('/public-key',handle(async(_req,res)=>respond(res,{publicKey:service.publicKey})));
 router.get('/subscription',handle(async(req,res)=>{
  if(typeof req.query.endpoint!=='string' || req.query.endpoint.length>2048)throw invalid('Indica una suscripción válida');
  const [rows]=await db.query('SELECT 1 FROM acceso.suscripciones_web_push WHERE usuario_id=:uid AND endpoint=:endpoint',{
   replacements:{uid:req.userId,endpoint:req.query.endpoint},logging:false});
  respond(res,{subscribed:rows.length>0});
 }));
 router.post('/subscription',handle(async(req,res)=>{
  const subscription=req.body?.subscription;
  if(!validSubscription(subscription))throw invalid('Suscripción Web Push inválida');
  await db.transaction(async transaction=>{
   const replacements={endpoint:subscription.endpoint,userId:req.userId,p256dh:subscription.keys.p256dh,auth:subscription.keys.auth};
   await db.query('DELETE FROM acceso.cola_web_push WHERE endpoint=:endpoint AND usuario_id<>:userId',{replacements,transaction,logging:false});
   await db.query(`INSERT INTO acceso.suscripciones_web_push(endpoint,usuario_id,p256dh,auth) VALUES(:endpoint,:userId,:p256dh,:auth)
    ON CONFLICT(endpoint) DO UPDATE SET usuario_id=EXCLUDED.usuario_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth,fecha_registro=now()`,{replacements,transaction,logging:false});
  });
  respond(res,{subscribed:true});
 }));
 router.delete('/subscription',handle(async(req,res)=>{
  const endpoint=req.body?.endpoint;
  if(typeof endpoint!=='string' || !endpoint || endpoint.length>2048)throw invalid('Indica la suscripción a desactivar');
  await db.query('DELETE FROM acceso.suscripciones_web_push WHERE usuario_id=:userId AND endpoint=:endpoint',{
   replacements:{userId:req.userId,endpoint},logging:false});
  respond(res,{subscribed:false});
 }));
 router.post('/test',handle(async(req,res)=>{
  const endpoint=req.body?.endpoint;
  if(typeof endpoint!=='string' || !endpoint || endpoint.length>2048)throw invalid('Activa primero las notificaciones en este navegador');
  const queued=await service.queueTest(req.userId,endpoint);
  if(!queued)throw invalid('Este navegador no tiene una suscripción activa para tu cuenta');
  respond(res,{queued});
 }));
 return router;
}
export default createWebPushRouter();
