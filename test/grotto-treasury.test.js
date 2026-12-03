'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const domain=require('../api/_security/grotto-treasury-domain');
const {handler}=require('../api/_security/grotto-treasury-handler');
const {treasureForVisit}=require('../pasture-grotto');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
function sample(){const r=treasureForVisit(1);return {title:r.gift.title,main:r.gift.main,lines:[...r.gift.lines],verse:r.gift.verse,reference:r.gift.reference,opening:[...r.opening],reflection:r.reflection,context:r.context,invitation:r.invitation,liveTitle:r.live.title,liveBody:r.live.body}}
const tony={id:'editor-test',username:'tony',role:'publisher'};
function request(method,body,origin='https://budao.org'){return {method,body,headers:{host:'budao.org',origin,'content-type':'application/json'}}}
async function call(fn,req){const result={headers:{}};const res={setHeader(k,v){result.headers[k]=v},status(n){result.status=n;return this},json(b){result.body=b;return this}};await fn(req,res);return result}
test('Phase 06A: validated content, fixed visual limits, no unrecognized fields or name data',()=>{
 const content=sample();assert.deepEqual(domain.normalize(content),content);
 for(const patch of [{title:''},{main:'山'.repeat(16)},{lines:['a','b']},{lines:['山'.repeat(19),'b','c']},{verse:'x'.repeat(101)},{reference:'x'.repeat(41)},{opening:['a','b','c']},{reflection:'a\nb'},{liveBody:'\u202eabc'},{recipient:'someone'},{attribution:'custom'},{id:'001'},{lines:'x'}])assert.throws(()=>domain.normalize({...content,...patch}));
 assert.equal(domain.normalize({...content,title:' 生命的宝贵 '}).title,'生命的宝贵');
});
test('Phase 06A: explicit review; approved content immutable; publish unavailable',()=>{
 for(const [state,action,confirmed,next] of [['draft','save',false,'draft'],['draft','submit',false,'submitted'],['submitted','return',false,'draft'],['submitted','approve',true,'approved']])assert.equal(domain.nextState(state,action,confirmed),next);
 for(const [state,action,confirmed] of [['draft','approve',true],['submitted','approve',false],['submitted','approve','true'],['submitted','save',false],['approved','save',true],['approved','return',true],['approved','publish',true],['draft','delete',true]])assert.throws(()=>domain.nextState(state,action,confirmed));
});
test('Phase 06A: authorization and origin gates precede database access',async()=>{
 let dbCalls=0;const db=()=>{dbCalls++;throw Error('must not access database')};
 const env={VERCEL_ENV:'production'},make=(actor,e=env)=>handler({auth:()=>actor,db,env:e,rate:()=>true});
 for(const [actor,e,req,status] of [[null,env,request('GET'),401],[{id:'x',username:'leo',role:'publisher'},env,request('GET'),403],[tony,{VERCEL_ENV:'preview'},request('GET'),503],[tony,{VERCEL_ENV:'preview'},request('POST',{action:'create',content:sample()}),503],[tony,env,request('POST',{action:'create'},'https://evil.example'),403],[tony,env,request('DELETE'),405],[tony,env,request('POST',{action:'create',content:{}}),400],[tony,env,request('POST',{action:'publish',id:'00000000-0000-4000-8000-000000000001',revision:1}),400]]){
  const r=await call(make(actor,e),req);assert.equal(r.status,status);assert.equal(r.headers['Cache-Control'],'no-store');
 }
 assert.equal(dbCalls,0);
});
test('Phase 06A: isolated PostgreSQL migration, revisions, review and rollback',async()=>{
 const {PGlite}=require('@electric-sql/pglite');const db=new PGlite();
 try{
  const sql=read('db/migrations/20261203_grotto_treasury.sql');await db.exec(sql);await db.exec(sql);
  const client={query:(s,p)=>db.query(s,p),release(){}};
  const fn=handler({auth:()=>tony,db:()=>({...client,connect:async()=>client}),env:{VERCEL_ENV:'production'},rate:()=>true});
  const post=b=>call(fn,request('POST',b));
  const get=()=>call(fn,request('GET'));
  const created=await post({action:'create',content:sample()});assert.equal(created.status,201);let row=created.body.draft;const id=row.id;assert.equal(row.revision,1);assert.equal(row.state,'draft');
  const mutate=async(action,extra={})=>post({action,id,revision:row.revision,...extra});
  assert.equal((await mutate('approve',{confirmed:true})).status,409);
  const saved=await mutate('save',{content:{...row.content,title:'新的题目'}});assert.equal(saved.status,200);row=saved.body.draft;assert.equal(row.revision,2);assert.equal(row.content.title,'新的题目');
  assert.equal((await post({action:'submit',id,revision:1})).status,409);
  row=(await mutate('submit')).body.draft;assert.equal(row.state,'submitted');assert.equal(row.revision,3);
  assert.equal((await mutate('approve')).status,409);assert.equal((await mutate('save',{content:sample()})).status,409);
  row=(await mutate('return')).body.draft;assert.equal(row.state,'draft');assert.equal(row.revision,4);
  row=(await mutate('submit')).body.draft;assert.equal(row.revision,5);
  row=(await mutate('approve',{confirmed:true})).body.draft;assert.equal(row.state,'approved');assert.equal(row.revision,6);assert.ok(row.approved_at);
  assert.equal((await mutate('save',{content:sample()})).status,409);assert.equal((await mutate('publish')).status,400);
  const listed=await get();assert.equal(listed.status,200);assert.equal(listed.body.drafts.length,1);assert.equal(listed.body.drafts[0].revision,6);assert.equal(listed.body.drafts[0].content.title,'新的题目');assert.ok(!('created_by' in listed.body.drafts[0]));
 }finally{await db.close()}
});
test('Phase 06A: no added serverless function, no public read, explicit preview sandbox',()=>{
 const html=read('grotto-treasury.html'),js=read('grotto-treasury.js'),handlerSource=read('api/_security/grotto-treasury-handler.js'),migration=read('scripts/ministry-production-migrate.js'),schema=read('db/migrations/20261203_grotto_treasury.sql');
 assert.ok(html.includes('id="workspace" hidden'));assert.ok(html.includes('本阶段仅建立编辑与审核，不向居民发布'));
 assert.ok(js.includes("demo?local(op,body):await request(op,body)"));assert.ok(js.includes("if(!demo)drafts=(await request()).drafts"));assert.ok(js.includes('BudaoPastureGrotto.drawGiftCard'));assert.ok(!/localStorage|sessionStorage|\.innerHTML/.test(js));
 assert.ok(handlerSource.includes("env.VERCEL_ENV!=='production'"));assert.ok(handlerSource.includes("if(!isSteward(actor))"));
 assert.ok(handlerSource.includes('FOR UPDATE'));assert.ok(handlerSource.includes('revision_conflict'));
 assert.ok(schema.includes('CREATE TABLE IF NOT EXISTS grotto_treasury_drafts'));assert.ok(!/DROP|DELETE|ALTER TABLE/i.test(schema));assert.ok(migration.includes('20261203_grotto_treasury.sql'));assert.ok(migration.includes('grotto_treasury_drafts'));
 assert.ok(read('api/publish-route.js').includes("service') === 'grotto-treasury'"));
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(r=>r.source==='/api/grotto-treasury'));
 assert.ok(read('tent-app.js').includes("treasury.href='/grotto-treasury.html'"));assert.ok(read('mobile-tent.js').includes('treasuryEntry.hidden=username!=="tony"'));
 assert.ok(!read('pasture-grotto.js').includes('/api/grotto-treasury'));
});
