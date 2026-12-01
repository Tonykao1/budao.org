'use strict';
const crypto=require('node:crypto');
const {sendJson}=require('./http');
const {getDatabaseUrl}=require('../../db/client');
function fingerprint(row){
 if(!row?.project||!row?.branch||!row?.database)return '';
 return crypto.createHash('sha256').update([row.project,row.branch,row.database].join('|')).digest('hex');
}
function makeHandler(deps={}){
 const env=deps.env||process.env;
 const db=deps.db||(()=>require('@neondatabase/serverless').neon(getDatabaseUrl(env)));
 return async(req,res)=>{
  const reply=(status,body)=>sendJson(res,status,body);
  if(req.method!=='GET')return reply(405,{ok:false});
  if(env.VERCEL_ENV!=='production'||!/^[a-f0-9]{64}$/.test(env.PASTURE_RELEASE_DB_FINGERPRINT||''))return reply(404,{ok:false});
  try{
   const row=(await db()("SELECT current_setting('neon.project_id',true) AS project,current_setting('neon.branch_id',true) AS branch,current_database() AS database, to_regclass('public.pasture_steward_audit') IS NOT NULL AS audit,to_regclass('public.pasture_steward_limits') IS NOT NULL AS limits,to_regclass('public.pasture_mail_preferences') IS NOT NULL AS consent,to_regclass('public.pasture_mail_consent_events') IS NOT NULL AS events,to_regclass('public.pasture_letter_outbox') IS NOT NULL AS outbox,to_regclass('public.pasture_letter_daily_budget') IS NOT NULL AS budget,EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pasture_letter_outbox' AND column_name='provider_id') AS receipt"))[0];
   const bound=fingerprint(row)===env.PASTURE_RELEASE_DB_FINGERPRINT;
   return reply(200,{ok:bound,databaseMatched:bound,schemaReady:bound&&!!(row.audit&&row.limits&&row.consent&&row.events&&row.outbox&&row.budget&&row.receipt)});
  }catch(_){return reply(503,{ok:false});}
 };
}
module.exports=makeHandler();module.exports._test={makeHandler,fingerprint};
