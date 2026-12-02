'use strict';
// The explicit entry action is an alternative to the existing preferences page.
// Record exactly the resident's verified choice; never infer consent from an email.
const NOTICE_VERSION='mail-entry-v2';
const CONSENT_VERSION='pasture-letter-v1';
const RECORD_SQL=`WITH changed AS (
 INSERT INTO pasture_mail_preferences(user_id,subscribed,consent_version,consent_event_id)
 SELECT u.id,$2,$3,gen_random_uuid() FROM pasture_users u WHERE u.id=$1::uuid AND u.status='ACTIVE'
 ON CONFLICT(user_id) DO UPDATE SET subscribed=EXCLUDED.subscribed,consent_version=EXCLUDED.consent_version,
 consent_event_id=EXCLUDED.consent_event_id,changed_at=now()
 WHERE pasture_mail_preferences.subscribed IS DISTINCT FROM EXCLUDED.subscribed
 OR pasture_mail_preferences.consent_version IS DISTINCT FROM EXCLUDED.consent_version
 RETURNING user_id,subscribed,consent_version,changed_at,consent_event_id
), recorded AS (
 INSERT INTO pasture_mail_consent_events(id,user_id,subscribed,consent_version,created_at,notice_source)
 SELECT consent_event_id,user_id,subscribed,consent_version,changed_at,'mail-entry-v2' FROM changed RETURNING id
), cancelled AS (
 UPDATE pasture_letter_outbox o SET state='CANCELLED' FROM changed c
 WHERE o.user_id=c.user_id AND o.letter_key='welcome-v1' AND NOT c.subscribed
 AND o.state='QUEUED' AND o.claimed_at IS NULL RETURNING o.id
) SELECT recorded.id FROM recorded`;
const QUEUE_SQL=`INSERT INTO pasture_letter_outbox(user_id,letter_key,consent_event_id)
 SELECT u.id,'welcome-v1',e.id FROM pasture_users u
 JOIN pasture_mail_preferences p ON p.user_id=u.id
 JOIN pasture_mail_consent_events e ON e.id=p.consent_event_id AND e.user_id=u.id
 WHERE u.id=$1::uuid AND u.status='ACTIVE' AND p.subscribed AND e.subscribed
 AND p.consent_version=$2 AND e.consent_version=$2
 ON CONFLICT(user_id,letter_key) DO UPDATE SET consent_event_id=EXCLUDED.consent_event_id,welcome_permission_id=NULL,state='QUEUED',created_at=now()
 WHERE pasture_letter_outbox.state IN ('QUEUED','CANCELLED') AND pasture_letter_outbox.claimed_at IS NULL
 AND pasture_letter_outbox.consent_event_id IS DISTINCT FROM EXCLUDED.consent_event_id RETURNING id`;
async function recordEntry(userId,body,{env=process.env,q}={}){
 if(body.welcomeNoticeVersion!==NOTICE_VERSION||typeof body.welcomeRequested!=='boolean')return 'NOT_REQUESTED';
 if(env.VERCEL_ENV!=='production'||env.PASTURE_WELCOME_ENTRY_ENABLED!=='1'||env.PASTURE_MAIL_CONSENT_ENABLED!=='1')return 'DISABLED';
 try {
  if(!q)q=require('@neondatabase/serverless').neon(require('../../db/client').getDatabaseUrl());
  const rows=await q(RECORD_SQL,[userId,body.welcomeRequested,CONSENT_VERSION]);
  if(body.welcomeRequested&&env.PASTURE_WELCOME_QUEUE_ENABLED==='1')await q(QUEUE_SQL,[userId,CONSENT_VERSION]);
  return rows.length?'RECORDED':'UNCHANGED';
 }catch(_){return 'UNAVAILABLE'}
}
module.exports={NOTICE_VERSION,CONSENT_VERSION,RECORD_SQL,QUEUE_SQL,recordEntry};
