'use strict';
// One approved card, one fixed audience ledger; never enroll new residents automatically.
const crypto=require('node:crypto');
const VERSION='pasture-letter-v1';
const ASSET='/pasture-assets/christmas-2026.png';
const URL='https://budao.org'+ASSET;
const END='2026-12-25T16:00:00Z'; // Christmas day ends in Beijing.
const GREETING={'zh-Hans':'圣诞快乐，同行者。','zh-Hant':'聖誕快樂，同行者。',en:'Merry Christmas, fellow traveler.',ja:'メリークリスマス、旅の仲間へ。',es:'Feliz Navidad, compañero de camino.',ko:'길동무님, 메리 크리스마스.'};
const LOCALES=require('../../global/pasture-mail-locale');
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
function hash(token){return typeof token==='string'&&TOKEN.test(token)?crypto.createHash('sha256').update(token).digest('hex'):null}
function render(token,locale){
 if(!hash(token))throw Error('invalid_token');
 const lang=LOCALES.validLocale(locale)?locale:'zh-Hans',c=LOCALES.get(lang);
 const unsub='https://budao.org/pasture-unsubscribe.html?lang='+lang+'#'+token;
 const subject='CHRISTMAS 2026 · BUDAO';
 // No remote open-tracking pixels, user-specific image URLs or clicks; one common card.
 return {subject,text:GREETING[lang]+'\n\n'+URL+'\n\nBUDAO · budao.org\n\n'+c.footer+'\n'+unsub,
 html:'<!doctype html><html lang="'+lang+'"><body style="margin:0;padding:24px 12px;background:#faf7f0;color:#5c4936;text-align:center;font-family:Georgia,serif"><main style="max-width:560px;margin:auto"><p>'+GREETING[lang]+'</p><img src="'+URL+'" alt="CHRISTMAS 2026 · budao.org" width="560" style="max-width:100%;height:auto;display:block;margin:auto"><p style="font-size:13px"><a href="'+URL+'" style="color:#5c4936">CHRISTMAS 2026</a></p><p style="font-size:12px">'+c.footer+' <a href="'+unsub+'" style="color:#5c4936">'+c.unsubscribe+'</a></p></main></body></html>'};
}
const ELIGIBLE="SELECT c.id FROM pasture_christmas_2026 c JOIN pasture_users u ON u.id=c.user_id JOIN pasture_mail_preferences p ON p.user_id=c.user_id JOIN pasture_mail_consent_events e ON e.id=p.consent_event_id AND e.user_id=c.user_id WHERE c.email_state='WAITING' AND u.status='ACTIVE' AND p.subscribed AND p.consent_version=$1 AND e.subscribed AND e.consent_version=$1 AND now()<$2::timestamptz ORDER BY c.inbox_at,c.id LIMIT 5";
const CLAIM="WITH candidate AS (SELECT c.id,e.id AS consent_id,COALESCE(l.locale,'zh-Hans') AS locale FROM pasture_christmas_2026 c JOIN pasture_users u ON u.id=c.user_id JOIN pasture_mail_preferences p ON p.user_id=c.user_id JOIN pasture_mail_consent_events e ON e.id=p.consent_event_id AND e.user_id=c.user_id LEFT JOIN pasture_mail_locale_preferences l ON l.user_id=c.user_id WHERE c.id=$1::uuid AND c.email_state='WAITING' AND u.status='ACTIVE' AND p.subscribed AND p.consent_version=$3 AND e.subscribed AND e.consent_version=$3 AND now()<$4::timestamptz FOR UPDATE OF c SKIP LOCKED) UPDATE pasture_christmas_2026 c SET email_state='CLAIMED',consent_event_id=candidate.consent_id,delivery_locale=candidate.locale,unsubscribe_hash=$2,claimed_at=now() FROM candidate WHERE c.id=candidate.id RETURNING c.id,c.delivery_locale AS locale";
const CHECK="SELECT u.email_ciphertext,u.email_nonce,u.email_tag,u.email_masked,u.email_hash FROM pasture_christmas_2026 c JOIN pasture_users u ON u.id=c.user_id JOIN pasture_mail_preferences p ON p.user_id=c.user_id AND p.consent_event_id=c.consent_event_id JOIN pasture_mail_consent_events e ON e.id=c.consent_event_id AND e.user_id=c.user_id WHERE c.id=$1::uuid AND c.email_state='CLAIMED' AND u.status='ACTIVE' AND p.subscribed AND p.consent_version=$2 AND e.subscribed AND e.consent_version=$2 AND now()<$3::timestamptz";
const BUDGET="INSERT INTO pasture_letter_daily_budget(day,attempts) VALUES((now() AT TIME ZONE 'UTC')::date,1) ON CONFLICT(day) DO UPDATE SET attempts=pasture_letter_daily_budget.attempts+1 WHERE pasture_letter_daily_budget.attempts<5 RETURNING attempts";
const FINISH="UPDATE pasture_christmas_2026 SET email_state=$2,provider_id=$3,provider_event=CASE WHEN $2='SENT' THEN 'sent' ELSE NULL END,sent_at=CASE WHEN $2='SENT' THEN now() ELSE NULL END WHERE id=$1::uuid AND email_state='CLAIMED' RETURNING id";
const UNSUB="WITH target AS (SELECT c.user_id,c.consent_event_id AS consent_id FROM pasture_christmas_2026 c WHERE c.unsubscribe_hash=$1 AND c.email_state IN ('CLAIMED','SENT','UNCERTAIN')),changed AS (UPDATE pasture_mail_preferences p SET subscribed=false,consent_version=$2,consent_event_id=gen_random_uuid(),changed_at=now() FROM target t WHERE p.user_id=t.user_id AND p.subscribed AND p.consent_event_id=t.consent_id RETURNING p.user_id,p.subscribed,p.consent_version,p.changed_at,p.consent_event_id),recorded AS (INSERT INTO pasture_mail_consent_events(id,user_id,subscribed,consent_version,created_at) SELECT consent_event_id,user_id,subscribed,consent_version,changed_at FROM changed RETURNING id) SELECT id FROM recorded";
const BIND="SELECT current_setting('neon.project_id',true) AS project,current_setting('neon.branch_id',true) AS branch,current_database() AS database";
function enabled(env){return env.VERCEL_ENV==='production'&&env.PASTURE_LETTER_DELIVERY_ENABLED==='1'&&env.PASTURE_LETTER_UNSUBSCRIBE_ENABLED==='1'&&env.PASTURE_MAIL_CONSENT_ENABLED==='1'&&env.PASTURE_LETTER_FREE_PLAN_CONFIRMED==='1'}
async function bound(q,env){
 const b=(await q(BIND))[0];
 return !!(b?.project&&b?.branch&&b?.database&&env.PASTURE_RELEASE_DB_FINGERPRINT===crypto.createHash('sha256').update([b.project,b.branch,b.database].join('|')).digest('hex'));
}
async function unsubscribe(q,token){const h=hash(token);if(!h)return false;try{return (await q(UNSUB,[h,VERSION])).length>0}catch(e){if(e?.code==='42P01')return false;throw e}}
async function processOne(q,id,{env,deliver,decrypt}){
 const token=crypto.randomBytes(32).toString('base64url');
 const claim=(await q(CLAIM,[id,hash(token),VERSION,END]))[0];
 if(!claim)return 'SKIPPED';
 async function finish(state,receipt=null){return (await q(FINISH,[id,state,receipt])).length===1}
 let email,letter;
 try{
  const row=(await q(CHECK,[id,VERSION,END]))[0];
  if(!row){await finish('CANCELLED');return 'CANCELLED'}
  email=decrypt(row,env);letter=render(token,claim.locale);
  const confirmed=(await q(CHECK,[id,VERSION,END]))[0];
  if(!confirmed||decrypt(confirmed,env)!==email){await finish('CANCELLED');return 'CANCELLED'}
 }catch(_){return 'CLAIMED'}
 try{
  const receipt=await deliver({to:email,...letter,idempotencyKey:'pasture-christmas-2026/'+id});
  if(receipt?.accepted!==true||!require('./pasture-letter-provider').validId(receipt.providerId))throw Error('unconfirmed');
  return await finish('SENT',receipt.providerId)?'SENT':'UNCERTAIN';
 }catch(_){try{await finish('UNCERTAIN')}catch(__){}return 'UNCERTAIN'}
}
async function runBatch(q,{env=process.env,provider,decrypt}={}){
 if(!enabled(env))return {state:'DISABLED'};
 if(!await bound(q,env))return {state:'BINDING_MISMATCH'};
 const jobs=await q(ELIGIBLE,[VERSION,END]);
 const transport=provider||require('./pasture-letter-provider').createProvider(env);
 const decode=decrypt||require('./pasture-steward')._test.decrypt;
 const outcomes={};
 for(const job of jobs){
  if(!(await q(BUDGET)).length)break;
  if(!provider)await new Promise(resolve=>setTimeout(resolve,650));
  const state=await processOne(q,job.id,{env,deliver:transport.deliver,decrypt:decode});
  outcomes[state]=(outcomes[state]||0)+1;
 }
 return {state:'PROCESSED',outcomes};
}
async function refreshStatuses(q,{env=process.env,provider}={}){
 if(env.VERCEL_ENV!=='production'||env.PASTURE_LETTER_STATUS_ENABLED!=='1'||!await bound(q,env))return 0;
 const transport=provider||require('./pasture-letter-provider').createProvider(env);
 const rows=await q("SELECT id,provider_id FROM pasture_christmas_2026 WHERE email_state='SENT' AND provider_id IS NOT NULL AND sent_at>=now()-interval '30 days' AND (provider_checked_at IS NULL OR provider_checked_at<now()-interval '20 hours') ORDER BY provider_checked_at NULLS FIRST,sent_at LIMIT 2");
 let count=0;
 for(const row of rows){try{const event=await transport.status(row.provider_id);await q("UPDATE pasture_christmas_2026 SET provider_event=COALESCE($2,provider_event),provider_checked_at=now() WHERE id=$1::uuid AND provider_id=$3",[row.id,event,row.provider_id]);count++}catch(_){}}
 return count;
}
function makeHandler(deps={}){
 const env=deps.env||process.env;
 const getResident=deps.getResident|| (async req=>{
  const domain=require('./pasture-auth-domain'),store=require('./pasture-auth-store');
  const token=domain.readCookie(req);if(!token)return null;
  return (await store.sessionByTokenHash(domain.tokenHash(token)))?.user||null;
 });
 const db=deps.db||(()=>require('@neondatabase/serverless').neon(require('../../db/client').getDatabaseUrl(env)));
 return async(req,res)=>{
  const reply=(s,b)=>require('./http').sendJson(res,s,b);
  res.setHeader('Cache-Control','private, no-store');
  if(env.VERCEL_ENV!=='production')return reply(404,{ok:false});
  if(req.method!=='GET')return reply(405,{ok:false});
  try{
   const u=await getResident(req);if(!u||u.status!=='ACTIVE')return reply(401,{ok:false});
   const q=db();if(!await bound(q,env))return reply(503,{ok:false});
   const card=(await q("SELECT 1 FROM pasture_christmas_2026 WHERE user_id=$1::uuid",[u.id])).length===1;
   return reply(200,{ok:true,card});
  }catch(_){return reply(503,{ok:false})}
 };
}
module.exports={bound,handler:makeHandler(),makeHandler,runBatch,refreshStatuses,unsubscribe,render,hash,processOne,ELIGIBLE,CLAIM,CHECK,BUDGET,FINISH,UNSUB,BIND,ASSET,END};
