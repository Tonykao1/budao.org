'use strict';
// Explicitly approved historical scope only; no automatic subscription backfill.
// An operator must record a fixed cutoff and scope reference. Never infer consent.
const LEGACY_SCOPE_SQL=`WITH enrolled AS (
 INSERT INTO pasture_welcome_permissions(user_id,source,notice_version,scope_reference)
 SELECT u.id,'LEGACY_ONE_TIME','welcome-entry-v1',$2 FROM pasture_users u
 WHERE u.status='ACTIVE' AND u.created_at <= $1::timestamptz AND u.created_at <= now()
 AND length(trim(u.email_ciphertext))>0
 AND NOT EXISTS (SELECT 1 FROM pasture_mail_preferences p WHERE p.user_id=u.id)
 AND NOT EXISTS (SELECT 1 FROM pasture_mail_consent_events e WHERE e.user_id=u.id)
 AND NOT EXISTS (SELECT 1 FROM pasture_letter_outbox o WHERE o.user_id=u.id AND o.letter_key='welcome-v1')
 ON CONFLICT(user_id) DO NOTHING RETURNING id,user_id
), queued AS (
 INSERT INTO pasture_letter_outbox(user_id,letter_key,welcome_permission_id)
 SELECT user_id,'welcome-v1',id FROM enrolled
 ON CONFLICT(user_id,letter_key) DO NOTHING RETURNING id
) SELECT count(*)::int AS queued FROM queued`;
async function queueLegacy(q,{env=process.env}={}){
 if(env.VERCEL_ENV!=='production'||env.PASTURE_WELCOME_LEGACY_ENABLED!=='1')return {state:'DISABLED'};
 const cutoff=env.PASTURE_WELCOME_LEGACY_CUTOFF,scope=env.PASTURE_WELCOME_LEGACY_SCOPE;
 if(typeof cutoff!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(cutoff)||!Number.isFinite(Date.parse(cutoff))||Date.parse(cutoff)>Date.now()||typeof scope!=='string'||!/^PS07-[A-Z0-9-]{4,80}$/.test(scope))return {state:'SCOPE_INVALID'};
 const rows=await q(LEGACY_SCOPE_SQL,[cutoff,scope]);
 return {state:'QUEUED',queued:Number(rows[0]?.queued||0)};
}
module.exports={LEGACY_SCOPE_SQL,queueLegacy};
