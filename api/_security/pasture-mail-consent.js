'use strict';
const {requireJsonPost,requireSameOrigin,sendJson}=require('./http');
const {consume}=require('./rate-limit');
const domain=require('./pasture-auth-domain');
const store=require('./pasture-auth-store');
const {getDatabaseUrl}=require('../../db/client');
const VERSION='pasture-letter-v1';
const NOTICE='我自愿订阅步道牧场来信（牧场功能更新、步道书信及同行邀请）。我可以随时退订，拒绝订阅不影响注册、读经或其他牧场功能。';
function makeHandler(deps={}){
 const env=deps.env||process.env;
 const getResident=deps.getResident|| (async req=>{
  const token=domain.readCookie(req);
  if(!token)return null;
  const session=await store.sessionByTokenHash(domain.tokenHash(token));
  return session?.user||null;
 });
 const db=deps.db||(()=>require('@neondatabase/serverless').neon(getDatabaseUrl()));
 const rate=deps.rate||consume;
 return async function(req,res){
  const reply=(code,body)=>sendJson(res,code,body);
  if(env.VERCEL_ENV!=='production'||env.PASTURE_MAIL_CONSENT_ENABLED!=='1')
   return reply(503,{ok:false,reason:'consent_disabled'});
  try{
   if(!['GET','POST'].includes(req.method))return reply(405,{ok:false,reason:'method_not_allowed'});
   let body;
   if(req.method==='POST'){
    const parsed=requireJsonPost(req,2048);if(parsed.error)return reply(parsed.status,{ok:false,reason:parsed.error});
    if(!requireSameOrigin(req))return reply(403,{ok:false,reason:'forbidden'});
    body=parsed.body;
    if(Object.keys(body).length!==3||body.action!=='setPreference'||typeof body.subscribed!=='boolean'||body.consentVersion!==VERSION)
     return reply(400,{ok:false,reason:'invalid_preference'});
   }
   const user=await getResident(req);
   if(!user||user.status!=='ACTIVE')return reply(401,{ok:false,reason:'unauthorized'});
   if(!rate('pasture-mail-consent:'+user.id,30,60_000))return reply(429,{ok:false,reason:'rate_limited'});
   const q=db();
   if(req.method==='GET'){
    const row=(await q('SELECT subscribed,consent_version AS "consentVersion",changed_at AS "changedAt" FROM pasture_mail_preferences WHERE user_id=$1::uuid',[user.id]))[0];
    return reply(200,{ok:true,subscribed:row?.subscribed===true&&row?.consentVersion===VERSION,consentVersion:VERSION,notice:NOTICE,changedAt:row?.changedAt||null});
   }
   // State and evidence written atomically, only on actual preference/version changes.
   // Resident ID derives exclusively from the authenticated session.
   const changed=await q("WITH changed AS (INSERT INTO pasture_mail_preferences(user_id,subscribed,consent_version,consent_event_id) VALUES($1::uuid,$2,$3,gen_random_uuid()) ON CONFLICT(user_id) DO UPDATE SET subscribed=EXCLUDED.subscribed,consent_version=EXCLUDED.consent_version,consent_event_id=EXCLUDED.consent_event_id,changed_at=now() WHERE pasture_mail_preferences.subscribed IS DISTINCT FROM EXCLUDED.subscribed OR pasture_mail_preferences.consent_version IS DISTINCT FROM EXCLUDED.consent_version RETURNING user_id,subscribed,consent_version,changed_at,consent_event_id), recorded AS (INSERT INTO pasture_mail_consent_events(id,user_id,subscribed,consent_version,created_at) SELECT consent_event_id,user_id,subscribed,consent_version,changed_at FROM changed RETURNING id) SELECT changed.changed_at AS \"changedAt\", recorded.id AS \"eventId\" FROM changed CROSS JOIN recorded",[user.id,body.subscribed,VERSION]);
   // Optional queue only after a new explicit consent. No delivery is triggered here.
   if(body.subscribed&&changed[0]?.eventId&&env.PASTURE_WELCOME_QUEUE_ENABLED==='1'){
    try{await require('./pasture-letter-store').queueWelcome(q,changed[0].eventId)}catch(_){/* Consent remains valid even if queueing fails. */}
   }
   return reply(200,{ok:true,subscribed:body.subscribed,consentVersion:VERSION,changed:changed.length>0});
  }catch(_){return reply(503,{ok:false,reason:'service_unavailable'});}
 };
}
module.exports=makeHandler();
module.exports._test={makeHandler,VERSION,NOTICE};
