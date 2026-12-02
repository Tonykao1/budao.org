'use strict';
const {requireJsonPost,requireSameOrigin,sendJson}=require('./http');
const {consume}=require('./rate-limit');
const domain=require('./pasture-auth-domain');
const store=require('./pasture-auth-store');
const {getDatabaseUrl}=require('../../db/client');
const VERSION='pasture-letter-v1',NOTICE='return-greeting-v1';
// Fixed historical cohort based on the last existing resident at PS-08 initiation.
const CUTOFF='2026-11-29T14:24:30.402Z';
const ELIGIBLE=`u.status='ACTIVE' AND u.created_at <= $2::timestamptz
 AND NOT EXISTS (SELECT 1 FROM pasture_mail_preferences p WHERE p.user_id=u.id)
 AND NOT EXISTS (SELECT 1 FROM pasture_mail_consent_events e WHERE e.user_id=u.id)
 AND NOT EXISTS (SELECT 1 FROM pasture_letter_outbox o WHERE o.user_id=u.id AND o.letter_key='welcome-v1')`;
const CHECK_SQL=`SELECT EXISTS(SELECT 1 FROM pasture_users u WHERE u.id=$1::uuid AND ${ELIGIBLE}) AS eligible`;
const CHOOSE_SQL=`WITH chosen AS (
 INSERT INTO pasture_mail_preferences(user_id,subscribed,consent_version,consent_event_id)
 SELECT u.id,$3,$4,gen_random_uuid() FROM pasture_users u WHERE u.id=$1::uuid AND ${ELIGIBLE}
 ON CONFLICT(user_id) DO NOTHING RETURNING user_id,subscribed,consent_version,consent_event_id,changed_at
), recorded AS (
 INSERT INTO pasture_mail_consent_events(id,user_id,subscribed,consent_version,created_at,notice_source)
 SELECT consent_event_id,user_id,subscribed,consent_version,changed_at,'return-greeting-v1' FROM chosen RETURNING id,user_id,subscribed
), queued AS (
 INSERT INTO pasture_letter_outbox(user_id,letter_key,consent_event_id)
 SELECT user_id,'welcome-v1',id FROM recorded WHERE subscribed AND $5::boolean
 ON CONFLICT(user_id,letter_key) DO NOTHING RETURNING id
) SELECT (SELECT count(*) FROM recorded)::int AS recorded,(SELECT count(*) FROM queued)::int AS queued`;
function makeHandler(deps={}){
 const env=deps.env||process.env;
 const getResident=deps.getResident||(async req=>{const token=domain.readCookie(req);if(!token)return null;return (await store.sessionByTokenHash(domain.tokenHash(token)))?.user||null});
 const db=deps.db||(()=>require('@neondatabase/serverless').neon(getDatabaseUrl()));
 const rate=deps.rate||consume;
 return async(req,res)=>{
  const reply=(status,body)=>sendJson(res,status,body);
  if(env.VERCEL_ENV!=='production'||env.PASTURE_RETURN_GREETING_ENABLED!=='1'||env.PASTURE_MAIL_CONSENT_ENABLED!=='1'||env.PASTURE_WELCOME_QUEUE_ENABLED!=='1')return reply(503,{ok:false,reason:'unavailable'});
  try{
   if(!['GET','POST'].includes(req.method))return reply(405,{ok:false,reason:'method_not_allowed'});
   let body;
   if(req.method==='POST'){
    const parsed=requireJsonPost(req,1024);if(parsed.error)return reply(parsed.status,{ok:false,reason:parsed.error});
    if(!requireSameOrigin(req))return reply(403,{ok:false,reason:'forbidden'});
    body=parsed.body;
    if(!body||Object.keys(body).length!==2||typeof body.accepted!=='boolean'||body.noticeVersion!==NOTICE)return reply(400,{ok:false,reason:'invalid_preference'});
   }
   const user=await getResident(req);if(!user||user.status!=='ACTIVE')return reply(401,{ok:false,reason:'unauthorized'});
   if(!rate('pasture-return-greeting:'+user.id,30,60000))return reply(429,{ok:false,reason:'rate_limited'});
   const q=db();
   if(req.method==='GET')return reply(200,{ok:true,eligible:(await q(CHECK_SQL,[user.id,CUTOFF]))[0]?.eligible===true,noticeVersion:NOTICE});
   const row=(await q(CHOOSE_SQL,[user.id,CUTOFF,body.accepted,VERSION,true]))[0];
   return reply(200,{ok:true,recorded:Number(row?.recorded)===1,queued:Number(row?.queued)===1});
  }catch(_){return reply(503,{ok:false,reason:'unavailable'})}
 };
}
module.exports=makeHandler();module.exports._test={makeHandler,CUTOFF,NOTICE,CHECK_SQL,CHOOSE_SQL};
