'use strict';
// Invoked only from existing protected production cron. Never performs an unsolicited backfill.
const {fingerprint}=require('./pasture-release-health')._test;
const {processOne}=require('./pasture-letter-worker');
const {createProvider}=require('./pasture-letter-provider');
const {VERSION}=require('./pasture-letter-domain');
async function runBatch(q,{env=process.env,provider,worker=processOne}={}){
 if(env.VERCEL_ENV!=='production'||env.PASTURE_LETTER_DELIVERY_ENABLED!=='1'||env.PASTURE_LETTER_UNSUBSCRIBE_ENABLED!=='1'||env.PASTURE_MAIL_CONSENT_ENABLED!=='1'||env.PASTURE_LETTER_FREE_PLAN_CONFIRMED!=='1')return {state:'DISABLED'};
 const binding=(await q("SELECT current_setting('neon.project_id',true) AS project,current_setting('neon.branch_id',true) AS branch,current_database() AS database"))[0];
 if(!env.PASTURE_RELEASE_DB_FINGERPRINT||fingerprint(binding)!==env.PASTURE_RELEASE_DB_FINGERPRINT)return {state:'BINDING_MISMATCH'};
 const transport=provider||createProvider(env);
 const legacy=await require('./pasture-welcome-legacy').queueLegacy(q,{env});
 const jobs=await q("SELECT o.id FROM pasture_letter_outbox o LEFT JOIN pasture_mail_preferences p ON p.user_id=o.user_id LEFT JOIN pasture_welcome_permissions w ON w.id=o.welcome_permission_id JOIN pasture_users u ON u.id=o.user_id WHERE o.state='QUEUED' AND o.letter_key='welcome-v1' AND ((p.subscribed AND p.consent_version=$1 AND p.consent_event_id=o.consent_event_id) OR ($2::boolean AND w.user_id=o.user_id AND w.revoked_at IS NULL AND w.scope_reference=$3 AND NOT EXISTS (SELECT 1 FROM pasture_mail_preferences p0 WHERE p0.user_id=o.user_id) AND NOT EXISTS (SELECT 1 FROM pasture_mail_consent_events e0 WHERE e0.user_id=o.user_id))) AND u.status='ACTIVE' ORDER BY o.created_at,o.id LIMIT 2",[VERSION,legacy.state==='QUEUED',env.PASTURE_WELCOME_LEGACY_SCOPE||null]);
 const outcomes={};
 for(const job of jobs){
  // Atomic quota reservation across cron retries/instances; counts attempts, not successes.
  const allowed=await q("INSERT INTO pasture_letter_daily_budget(day,attempts) VALUES((now() AT TIME ZONE 'UTC')::date,1) ON CONFLICT(day) DO UPDATE SET attempts=pasture_letter_daily_budget.attempts+1 WHERE pasture_letter_daily_budget.attempts<5 RETURNING attempts");
  if(!allowed.length)break;
  const result=await worker(q,job.id,{env,deliver:transport.deliver});
  outcomes[result.state]=(outcomes[result.state]||0)+1;
 }
 return {state:'PROCESSED',outcomes};
}
async function refreshStatuses(q,{env=process.env,provider}={}){
 if(env.VERCEL_ENV!=='production'||env.PASTURE_LETTER_STATUS_ENABLED!=='1')return {state:'DISABLED'};
 const binding=(await q("SELECT current_setting('neon.project_id',true) AS project,current_setting('neon.branch_id',true) AS branch,current_database() AS database"))[0];
 if(!env.PASTURE_RELEASE_DB_FINGERPRINT||fingerprint(binding)!==env.PASTURE_RELEASE_DB_FINGERPRINT)return {state:'BINDING_MISMATCH'};
 const transport=provider||createProvider(env);
 const rows=await q("SELECT id,provider_id FROM pasture_letter_outbox WHERE state='SENT' AND provider_id IS NOT NULL AND sent_at>=now()-interval '30 days' AND (provider_checked_at IS NULL OR provider_checked_at<now()-interval '20 hours') ORDER BY provider_checked_at NULLS FIRST,sent_at LIMIT 3");
 let checked=0,unavailable=0;
 for(const row of rows){
  try{
   const event=await transport.status(row.provider_id);
   await q("UPDATE pasture_letter_outbox SET provider_event=COALESCE($2,provider_event),provider_checked_at=now() WHERE id=$1::uuid AND provider_id=$3",[row.id,event,row.provider_id]);
   checked++;
  }catch(_){unavailable++;}
 }
 return {state:'CHECKED',checked,unavailable};
}
module.exports={runBatch,refreshStatuses};
