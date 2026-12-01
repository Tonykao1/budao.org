'use strict';
const NOTICE_VERSION='welcome-entry-v1';
const RECORD_SQL=`INSERT INTO pasture_welcome_permissions(user_id,source,notice_version)
 SELECT u.id,'ENTRY_CHECKBOX',$2 FROM pasture_users u
 WHERE u.id=$1::uuid AND u.status='ACTIVE'
 AND NOT EXISTS (SELECT 1 FROM pasture_mail_consent_events e WHERE e.user_id=u.id AND NOT e.subscribed)
 ON CONFLICT(user_id) DO NOTHING RETURNING id`;
async function recordEntry(userId,body,{env=process.env,q}={}){
 if(env.VERCEL_ENV!=='production'||env.PASTURE_WELCOME_ENTRY_ENABLED!=='1')return 'DISABLED';
 if(body.welcomeRequested!==true||body.welcomeNoticeVersion!==NOTICE_VERSION)return 'NOT_REQUESTED';
 try {
  if(!q)q=require('@neondatabase/serverless').neon(require('../../db/client').getDatabaseUrl());
  const rows=await q(RECORD_SQL,[userId,NOTICE_VERSION]);
  return rows.length?'RECORDED':'UNCHANGED';
 }catch(_){return 'UNAVAILABLE'}
}
module.exports={NOTICE_VERSION,RECORD_SQL,recordEntry};
