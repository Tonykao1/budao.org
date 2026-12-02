'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),path=require('node:path');
const {makeHandler,CUTOFF,NOTICE,CHECK_SQL,CHOOSE_SQL}=require('../api/_security/pasture-return-greeting')._test;
const env={VERCEL_ENV:'production',PASTURE_RETURN_GREETING_ENABLED:'1',PASTURE_MAIL_CONSENT_ENABLED:'1',PASTURE_WELCOME_QUEUE_ENABLED:'1'};
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function response(){return {setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}}}
const req={method:'POST',headers:{'content-type':'application/json',origin:'https://budao.org',host:'budao.org'},body:{accepted:true,noticeVersion:NOTICE}};
test('return greeting fails closed on preview, forged origin, malformed or unauthenticated request',async()=>{
 const db=()=>assert.fail('unexpected DB');
 for(const [e,request,user,code] of [[{},req,{id:uid(1),status:'ACTIVE'},503],[env,{...req,headers:{...req.headers,origin:'https://other.test'}},{id:uid(1),status:'ACTIVE'},403],[env,{...req,body:{...req.body,userId:uid(2)}},{id:uid(1),status:'ACTIVE'},400],[env,req,null,401]]){
  const r=response();await makeHandler({env:e,db,getResident:async()=>user,rate:()=>true})(request,r);assert.equal(r.code,code);
 }
});
test('PS08 isolated PostgreSQL: existing undecided residents only, explicit accept/decline, no duplicates',async()=>{
 const db=new PGlite(),q=async(s,p=[]) => (await db.query(s,p)).rows;
 try{
  await db.exec("CREATE TABLE pasture_users(id uuid PRIMARY KEY,status text NOT NULL,created_at timestamptz NOT NULL)");
  for(const file of ['pasture-mail-consent.sql','pasture-letter-outbox.sql','pasture-welcome-entry.sql'])
   await db.exec(fs.readFileSync(path.join(__dirname,'../db/migrations',file),'utf8'));
  for(const [n,status,date] of [[1,'ACTIVE','2026-11-01'],[2,'ACTIVE','2026-11-01'],[3,'ACTIVE','2026-12-01'],[4,'SUSPENDED','2026-11-01'],[5,'ACTIVE','2026-11-01']])
   await q("INSERT INTO pasture_users VALUES($1,$2,$3)",[uid(n),status,date]);
  const check=async(n)=>(await q(CHECK_SQL,[uid(n),CUTOFF]))[0].eligible;
  const choose=async(n,accepted)=>(await q(CHOOSE_SQL,[uid(n),CUTOFF,accepted,'pasture-letter-v1',true]))[0];
  await q("INSERT INTO pasture_mail_preferences(user_id,subscribed,consent_version) VALUES($1,false,'pasture-letter-v1')",[uid(5)]);
  assert.equal(await check(1),true);assert.equal(await check(2),true);
  for(const n of [3,4,5])assert.equal(await check(n),false);
  assert.deepEqual(await choose(1,true),{recorded:1,queued:1});
  assert.deepEqual(await choose(2,false),{recorded:1,queued:0});
  for(const n of [1,2,3,4,5]){assert.equal(await check(n),false);assert.deepEqual(await choose(n,true),{recorded:0,queued:0})}
  const events=await q("SELECT subscribed,notice_source FROM pasture_mail_consent_events ORDER BY subscribed");
  assert.deepEqual(events,[{subscribed:false,notice_source:NOTICE},{subscribed:true,notice_source:NOTICE}]);
  assert.equal((await q("SELECT count(*)::int AS n FROM pasture_letter_outbox"))[0].n,1);
 }finally{await db.close()}
});
