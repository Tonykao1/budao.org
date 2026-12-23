'use strict';
const {requireJsonPost,requireSameOrigin,sendJson}=require('./http');
const {mailbox,vault}=require('./mailbox-core');
const {getAuthenticatedPublisher,isSteward}=require('./auth');
const {consume}=require('./rate-limit');
const {bound}=require('./pasture-christmas-2026');

module.exports=async function handle(req,res,url){
 const env=process.env;
 const fail=status=>sendJson(res,status,{ok:false});
 try{
  if(env.VERCEL_ENV!=='production')return fail(404);
  if(!requireSameOrigin(req))return fail(403);
  const {body,error,status}=requireJsonPost(req);
  if(error)return fail(status);
  const admin=url.searchParams.get('mailbox')==='steward';
  let actor;
  if(admin){
   if(env.PASTURE_STEWARD_ENABLED!=='1'||!isSteward(getAuthenticatedPublisher(req)))return fail(403);
   actor='steward';
  }else{
   const domain=require('./pasture-auth-domain'),store=require('./pasture-auth-store');
   const token=domain.readCookie(req);
   const u=token&&(await store.sessionByTokenHash(domain.tokenHash(token)))?.user;
   if(!u||u.status!=='ACTIVE')return fail(401);
   actor=u.id;
  }
  if(!consume('inbox:'+actor,120,60000)||
    (body.action==='send'&&!consume('post:'+actor,10,60000)))return fail(429);
  const q=require('@neondatabase/serverless').neon(require('../../db/client').getDatabaseUrl(env));
  if(!await bound(q,env))return fail(503);
  const box=vault(env.PASTURE_EMAIL_ENCRYPTION_SECRET||env.PASTURE_SESSION_SECRET||env.BUDAO_SESSION_SECRET);
  const result=admin&&body.action==='directory'?
    {rows:await q("SELECT id,email_masked AS label FROM pasture_users WHERE status='ACTIVE' ORDER BY created_at,id")}:
    await mailbox(q,box,actor,body);
  return sendJson(res,200,{ok:true,...result});
 }catch(e){return fail(e.mailStatus||503)}
};
