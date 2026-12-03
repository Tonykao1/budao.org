'use strict';
const {randomUUID}=require('node:crypto');
const {getAuthenticatedPublisher,isSteward}=require('./auth');
const {requireSameOrigin,requireJsonPost,sendJson}=require('./http');
const {consume}=require('./rate-limit');
const {normalize,nextState,fail,uuid}=require('./grotto-treasury-domain');
let pool;
function database(){
 if(!process.env.DATABASE_URL)fail(503,'treasury_unavailable');
 return pool ||= new (require('pg').Pool)({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:4000,idleTimeoutMillis:10000});
}
const columns='id,content,state,revision,created_at,updated_at,approved_at';
function handler(deps={}){
 const auth=deps.auth||getAuthenticatedPublisher,db=deps.db||database,rate=deps.rate||consume,env=deps.env||process.env;
 return async function treasury(req,res){
  try{
   const actor=auth(req);
   if(!actor)fail(401,'unauthorized');
   if(!isSteward(actor))fail(403,'treasury_forbidden');
   // Fail closed in preview; never bind production database to a preview.
   if(env.VERCEL_ENV!=='production')fail(503,'treasury_preview_readonly');
   if(req.method==='GET'){
    const {rows}=await db().query('SELECT '+columns+' FROM grotto_treasury_drafts ORDER BY updated_at DESC LIMIT 200');
    return sendJson(res,200,{ok:true,drafts:rows});
   }
   if(req.method!=='POST')fail(405,'method_not_allowed');
   if(!requireSameOrigin(req))fail(403,'forbidden');
   const parsed=requireJsonPost(req,16384);
   if(parsed.error)fail(parsed.status,parsed.error);
   if(!rate('grotto-treasury:'+actor.id,40,60000))fail(429,'rate_limited');
   const b=parsed.body;
   if(b.action==='create'){
    const content=normalize(b.content);
    const {rows}=await db().query('INSERT INTO grotto_treasury_drafts(id,content,created_by,updated_by) VALUES($1,$2::jsonb,$3,$3) RETURNING '+columns,[randomUUID(),JSON.stringify(content),actor.id]);
    return sendJson(res,201,{ok:true,draft:rows[0]});
   }
   if(!uuid.test(b.id||'')||!Number.isSafeInteger(b.revision)||b.revision<1)fail(400,'invalid_revision');
   if(!['save','submit','return','approve'].includes(b.action))fail(400,'invalid_action');
   const client=await db().connect();
   try{
    await client.query('BEGIN');
    const prior=await client.query('SELECT '+columns+' FROM grotto_treasury_drafts WHERE id=$1 FOR UPDATE',[b.id]);
    const row=prior.rows[0];
    if(!row)fail(404,'draft_missing');
    if(row.revision!==b.revision)fail(409,'revision_conflict');
    const state=nextState(row.state,b.action,b.confirmed);
    const content=normalize(b.action==='save'?b.content:row.content);
    const {rows}=await client.query("UPDATE grotto_treasury_drafts SET content=$2::jsonb,state=$3,revision=revision+1,updated_by=$4,updated_at=now(),approved_by=CASE WHEN $3='approved' THEN $4 ELSE NULL END,approved_at=CASE WHEN $3='approved' THEN now() ELSE NULL END WHERE id=$1 RETURNING "+columns,[b.id,JSON.stringify(content),state,actor.id]);
    await client.query('COMMIT');
    return sendJson(res,200,{ok:true,draft:rows[0]});
   }catch(e){try{await client.query('ROLLBACK')}catch(_){}throw e}finally{client.release()}
  }catch(e){return sendJson(res,e.status||503,{ok:false,reason:e.status?e.message:'treasury_unavailable'})}
 };
}
module.exports=handler();
module.exports.handler=handler;
