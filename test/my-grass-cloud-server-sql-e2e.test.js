'use strict';
// Actual production HTTP handler + actual production SQL store methods, backed
// by entirely synthetic PGlite. No Neon credentials, real cookies or R2 keys.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const Cloud=require('../my-grass-cloud-v1.js');
const Domain=require('../api/_security/my-grass-cloud-domain.js');
const handlerModule=require('../api/_security/my-grass-cloud-handler.js')._test;
const makeHandler=handlerModule.makeHandler;
const realOwner=handlerModule.authenticatedOwner;
const Auth=require('../api/_security/pasture-auth-domain.js');
const SESSION_SECRET='synthetic-only-session-hmac-secret-2026-at-least-32-bytes';
const makeAudio=require('../api/_security/my-grass-cloud-audio-handler.js').makeHandler;
const makeCloudStore=require('../api/_security/my-grass-cloud-store.js')._test.makeStore;
const makeAudioStore=require('../api/_security/my-grass-cloud-audio-store.js')._test.makeStore;
const A='11111111-2222-3333-4444-555555555555',B='99999999-2222-3333-4444-555555555555';
const RECORD='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',AUDIO='cccccccc-dddd-4eee-8fff-111111111111';
const PHRASE='only synthetic audio and text in isolated API QA 2026';
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function response(){return {code:0,body:null,headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},
 status(c){this.code=c;return this},json(o){this.body=o;return this}}}
function request(method,action,body={},opts={}){
 return {method,url:'/api/my-grass-cloud?'+new URLSearchParams({action,...opts.params}),
  headers:{host:'budao.org',origin:opts.origin??'https://budao.org',
   'content-type':opts.contentType??'application/json','x-forwarded-for':'203.0.113.7'},
  body};
}
function clientFactory(db){
 return ()=>async (strings,...args)=>{
  const sql=strings.reduce((acc,x,i)=>acc+x+(i<args.length?'$'+(i+1):''),'');
  return (await db.query(sql,args)).rows;
 };
}
async function fixture(){
 const db=new PGlite();
 await db.exec('CREATE TABLE pasture_users(id uuid PRIMARY KEY, status text NOT NULL DEFAULT \'ACTIVE\');');
 await db.exec(fs.readFileSync(require.resolve('../db/migrations/my-grass-cloud-phase1.sql'),'utf8'));
 await db.exec(fs.readFileSync(require.resolve('../db/migrations/my-grass-cloud-audio-parts.sql'),'utf8'));
 for(const owner of [A,B])await db.query('INSERT INTO pasture_users(id) VALUES($1)',[owner]);
 const store=makeCloudStore({clientFactory:clientFactory(db)});
 const audioStore=makeAudioStore({clientFactory:clientFactory(db)});
 const received=[];
 const sign=input=>{received.push({method:input.method,owner:input.owner,audioId:input.audioId});
  return {url:'https://synthetic.r2.invalid/fake-key',headers:input.method==='PUT'?{
   'Content-Type':'application/octet-stream',
   'x-amz-checksum-sha256':Buffer.from(input.sha256,'hex').toString('base64')}: {},
   method:input.method,expiresAt:'2030-01-01T00:00:00.000Z'};};
 let headValid=false;
 const checkR2=async(url,options)=>{
  assert.equal(url,'https://synthetic.r2.invalid/fake-key');
  assert.equal(options.method,'HEAD');
  return {ok:true,headers:{get:k=>k==='content-length'?'100':
   k==='x-amz-checksum-sha256'?(headValid?Buffer.from('a'.repeat(64),'hex').toString('base64'):'invalid'):null}};
 };
 const audio=makeAudio({store:audioStore,sign,fetchImpl:checkR2,gate:()=>true});
 // The real cookie parser and session-HMAC/activated-card gate execute for
 // every integration request. Only the private session/card *databases* are fake.
 const tokenA='synthetic-cookie-user-a',tokenB='synthetic-cookie-user-b';
 const sessionHash=t=>Auth.tokenHash(t,{PASTURE_SESSION_SECRET:SESSION_SECRET});
 const cards=new Map([[A,'ACTIVATED'],[B,'ACTIVATED']]);
 const users=new Map([[sessionHash(tokenA),{id:A,status:'ACTIVE'}],
                      [sessionHash(tokenB),{id:B,status:'ACTIVE'}]]);
 const identify=req=>realOwner(req,{auth:{readCookie:Auth.readCookie,tokenHash:sessionHash},
  sessions:{sessionByTokenHash:async hash=>{const user=users.get(hash);return user?{user}:null}},
  cards:{cardForUser:async id=>({status:cards.get(id)||'NONE'})}});
 const handler=makeHandler({enabled:()=>true,identify,store,rateLimit:()=>true,audio});
 const call=async(owner,method,action,body={},options={})=>{
  const req=request(method,action,body,options);
  if(owner===A)req.headers.cookie='budao_pasture_session='+tokenA;
  else if(owner===B)req.headers.cookie='budao_pasture_session='+tokenB;
  const res=response();await handler(req,res);
  assert.equal(res.headers['cache-control'],'no-store');
  assert.equal(res.headers['x-content-type-options'],'nosniff');
  assert.equal(res.headers['referrer-policy'],'no-referrer');
  return res;
 };
 return {db,store,audioStore,call,received,setCard:(owner,status)=>cards.set(owner,status),revokeSession:owner=>users.delete(sessionHash(owner===A?tokenA:tokenB)),headPass:()=>{headValid=true}};
}
test('full HTTP and real SQL store: vault creation, AES-GCM folio, CAS, owner isolation, tombstone',async()=>{
 const x=await fixture();
 try{
  const {key,descriptor}=await Cloud.createVault({owner:A,passphrase:PHRASE});
  assert.equal((await x.call(A,'GET','status')).body.vault,null);
  assert.equal((await x.call(A,'POST','commit',{action:'commit',recordId:RECORD,expectedRevision:0})).code,409);
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:descriptor})).code,201);
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:descriptor})).code,409);
  const wrongPass=await Cloud.createVault({owner:B,passphrase:'a different safe synthetic passphrase'});
  assert.equal((await x.call(B,'POST','initVault',{action:'initVault',vault:wrongPass.descriptor})).code,201);
  const sealed=await Cloud.sealRecord({key,owner:A,id:RECORD,kind:'folio',
   data:{verse:'MRK.10.32',reflection:'only fake private study text'}});
  assert.ok(!JSON.stringify(sealed).includes('only fake private'));
  let r=await x.call(A,'POST','commit',{action:'commit',expectedRevision:0,...sealed});
  assert.equal(r.code,200);assert.equal(r.body.revision,1);
  assert.equal((await x.call(A,'POST','commit',{action:'commit',expectedRevision:0,...sealed})).code,409);
  assert.equal((await x.call(A,'POST','commit',{action:'commit',expectedRevision:4,...sealed})).code,409);
  r=await x.call(B,'GET','get',{}, {params:{recordId:RECORD}});
  assert.equal(r.code,404);
  assert.equal((await x.call(B,'GET','list')).body.records.length,0);
  r=await x.call(A,'GET','get',{}, {params:{recordId:RECORD}});
  assert.equal(r.code,200);
  assert.equal(r.body.record.revision,1);
  assert.deepEqual(await Cloud.openRecord({key,owner:A,record:r.body.record}),
   {verse:'MRK.10.32',reflection:'only fake private study text'});
  assert.ok(!JSON.stringify(r.body).includes('only fake private'));
  const newer=await Cloud.sealRecord({key,owner:A,id:RECORD,kind:'folio',data:{verse:'MRK.10.33'}});
  r=await x.call(A,'POST','commit',{action:'commit',expectedRevision:1,...newer});
  assert.equal(r.code,200);assert.equal(r.body.revision,2);
  assert.equal((await x.call(A,'POST','commit',{action:'commit',expectedRevision:1,...sealed})).code,409);
  r=await x.call(A,'POST','tombstone',{action:'tombstone',recordId:RECORD,expectedRevision:2});
  assert.equal(r.code,200);assert.equal(r.body.deleted,true);assert.equal(r.body.revision,3);
  assert.equal((await x.call(A,'POST','commit',{action:'commit',expectedRevision:3,...sealed})).code,409);
  assert.equal((await x.call(A,'POST','tombstone',{action:'tombstone',recordId:RECORD,expectedRevision:3})).code,409);
  const tomb=await x.call(A,'GET','get',{}, {params:{recordId:RECORD}});
  assert.equal(tomb.body.record.deleted,true);
  assert.equal(tomb.body.record.ciphertext,null);
  const rows=await x.db.query('SELECT count(*)::int AS n FROM my_grass_cloud_records WHERE owner_id=$1',[A]);
  assert.equal(rows.rows[0].n,1);
 }finally{await x.db.close()}
});
test('real HTTP middleware refuses missing resident card, wrong origin, invalid record data and exhausted rate limit',async()=>{
 const x=await fixture();
 try{
  const descriptor=(await Cloud.createVault({owner:A,passphrase:PHRASE})).descriptor;
  assert.equal((await x.call(null,'GET','status')).code,401);
  x.setCard(A,'PENDING');
  assert.equal((await x.call(A,'GET','status')).code,401,'unactivated card must not access cloud');
  x.setCard(A,'ACTIVATED');
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:descriptor},{origin:'https://evil.invalid'})).code,403);
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:descriptor},{origin:'http://budao.org'})).code,403,'same host over HTTP must not pass cookie CSRF gate');
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:descriptor},{contentType:'text/plain'})).code,415);
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:descriptor})).code,201);
  assert.equal((await x.call(A,'POST','commit',{action:'commit',expectedRevision:0,recordId:'bad'})).code,400);
  assert.equal((await x.call(A,'POST','commit',{action:'commit',expectedRevision:0,
   recordId:RECORD,kind:'folio',nonce:'not base64',ciphertext:'bad',sha256:'0'.repeat(64)})).code,400);
  const limit=makeHandler({enabled:()=>true,identify:async()=>A,store:x.store,rateLimit:()=>false});
  const denied=response();await limit(request('GET','status'),denied);
  assert.equal(denied.code,429);
  x.revokeSession(A);
  assert.equal((await x.call(A,'GET','status')).code,401,'revoked synthetic cookie must not access cloud');
  const noAuth=makeHandler({enabled:()=>true,identify:async()=>null,store:x.store,rateLimit:()=>true});
  const denied2=response();await noAuth(request('GET','status'),denied2);
  assert.equal(denied2.code,401);
  let hits=0;
  const disabled=makeHandler({enabled:()=>false,identify:async()=>{hits++;return A},
   store:{vaultForOwner:async()=>{hits++}},rateLimit:()=>true});
  const denied3=response();await disabled(request('GET','status'),denied3);
  assert.equal(denied3.code,503);assert.equal(hits,0);
 }finally{await x.db.close()}
});
test('real storage layer exercises pagination cursor across >100 records without leaking other owner',async()=>{
 const x=await fixture();
 try{
  const a=(await Cloud.createVault({owner:A,passphrase:PHRASE})).descriptor;
  const b=(await Cloud.createVault({owner:B,passphrase:PHRASE+' different'})).descriptor;
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:a})).code,201);
  assert.equal((await x.call(B,'POST','initVault',{action:'initVault',vault:b})).code,201);
  // Server stores opaque fake bytes; no real passage or voice is used here.
  const rows=Array.from({length:102},(_,i)=>(
   '('+[
    "'"+A+"'","'00000000-0000-4000-8000-"+(i+1).toString(16).padStart(12,'0')+"'",
    "'folio'","1","'AAAAAAAAAAAAAAAA'","'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'","'"+'f'.repeat(64)+"'"
   ].join(',')+')')).join(',');
  await x.db.exec('INSERT INTO my_grass_cloud_records(owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256) VALUES '+rows);
  let r=await x.call(A,'GET','list');
  assert.equal(r.code,200);assert.equal(r.body.records.length,100);assert.ok(r.body.nextCursor);
  const seen=new Set(r.body.records.map(v=>v.recordId));
  r=await x.call(A,'GET','list',{}, {params:{after:r.body.nextCursor}});
  assert.equal(r.body.records.length,2);assert.equal(r.body.nextCursor,null);
  for(const v of r.body.records)assert.equal(seen.has(v.recordId),false);
  assert.equal((await x.call(B,'GET','list')).body.records.length,0);
 }finally{await x.db.close()}
});
test('actual audio lease handler + SQL audio store: owner isolation, HEAD checksum and verified GET',async()=>{
 const x=await fixture();
 try{
  const a=(await Cloud.createVault({owner:A,passphrase:PHRASE})).descriptor;
  const b=(await Cloud.createVault({owner:B,passphrase:PHRASE+' other'})).descriptor;
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:a})).code,201);
  assert.equal((await x.call(B,'POST','initVault',{action:'initVault',vault:b})).code,201);
  const originalSha='a'.repeat(64),item={audioId:AUDIO,index:0,sha256:originalSha,size:100};
  let r=await x.call(A,'POST','audioLease',{action:'audioLease',operation:'upload',...item});
  assert.equal(r.code,200);assert.equal(r.body.method,'PUT');
  r=await x.call(A,'POST','audioLease',{action:'audioLease',operation:'upload',...item});
  assert.equal(r.code,200);assert.equal(r.body.alreadyVerified,false);
  r=await x.call(A,'POST','audioLease',{action:'audioLease',operation:'upload',...item,sha256:'b'.repeat(64)});
  assert.equal(r.code,409);
  assert.equal((await x.call(B,'GET','audioStatus',{}, {params:{audioId:AUDIO,index:0}})).body.verified,false);
  assert.equal((await x.call(B,'POST','audioVerify',{action:'audioVerify',audioId:AUDIO,index:0})).code,404);
  assert.equal((await x.call(A,'POST','audioLease',{action:'audioLease',operation:'download',audioId:AUDIO,index:0})).code,404);
  assert.equal((await x.call(A,'POST','audioVerify',{action:'audioVerify',audioId:AUDIO,index:0})).code,409);
  assert.equal((await x.audioStore.getPart(A,AUDIO,0)).verified,false);
  x.headPass();
  r=await x.call(A,'POST','audioVerify',{action:'audioVerify',audioId:AUDIO,index:0});
  assert.equal(r.code,200);assert.equal(r.body.verified,true);
  r=await x.call(A,'POST','audioLease',{action:'audioLease',operation:'download',audioId:AUDIO,index:0});
  assert.equal(r.code,200);assert.equal(r.body.method,'GET');
  r=await x.call(A,'POST','audioCommit',{action:'audioCommit',audioId:AUDIO,
   originalSha256:'f'.repeat(64),parts:[{index:0,size:100,sha256:originalSha}]});
  assert.equal(r.code,200);assert.equal(r.body.verified,true);
  assert.equal((await x.call(A,'GET','audioStatus',{}, {params:{audioId:AUDIO,index:0}})).body.verified,true);
  const fromOther=await x.audioStore.getPart(B,AUDIO,0);
  assert.equal(fromOther,null);
  // Nothing in this test ever reaches a real R2 provider or user account.
  assert.ok(x.received.every(v=>v.owner===A));
 }finally{await x.db.close()}
});
test('real SQL operation budget fails closed at 100000 with no extra signed URLs or rows',async()=>{
 const x=await fixture();
 try{
  const desc=(await Cloud.createVault({owner:A,passphrase:PHRASE})).descriptor;
  assert.equal((await x.call(A,'POST','initVault',{action:'initVault',vault:desc})).code,201);
  await x.db.exec("INSERT INTO my_grass_cloud_r2_ops(month_start,reserved_count) VALUES(date_trunc('month',now() AT TIME ZONE 'UTC')::date,100000)");
  const r=await x.call(A,'POST','audioLease',{action:'audioLease',operation:'upload',
   audioId:AUDIO,index:0,size:100,sha256:'a'.repeat(64)});
  assert.equal(r.code,429);assert.equal(r.body.reason,'operation_quota_exhausted');
  assert.equal(await x.audioStore.getPart(A,AUDIO,0),null);
 }finally{await x.db.close()}
});
