'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {makeHandler,enabled}=require('../api/_security/my-grass-cloud-audio-handler.js');
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');
const OWNER='11111111-2222-3333-4444-555555555555';
const OTHER='99999999-2222-3333-4444-555555555555';
const AUDIO='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const SHA='1a'.repeat(32),BAD='2b'.repeat(32);
const fakeSign=(input)=>({url:'https://synthetic.r2.invalid/no-real-object',headers:input.method==='PUT'?{
 'Content-Type':'application/octet-stream','x-amz-checksum-sha256':Buffer.from(input.sha256,'hex').toString('base64')
}:{},method:input.method,expiresAt:'2026-12-02T00:01:00.000Z'});
function response(){
 return {code:null,headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},
 status(n){this.code=n;return this},json(v){this.body=v;return this}};
}
function fixture(){
 const table=new Map();
 let budget=true;
 const store={
  async getPart(owner,audioId,index){return table.get(owner+audioId+index)||null},
  async reservePart(owner,part){
   const key=owner+part.audioId+part.index,existing=table.get(key);
   if(existing&& (existing.sha256!==part.sha256||existing.size!==part.size))return null;
   if(!existing)table.set(key,{sha256:part.sha256,size:part.size,verified:false});
   return table.get(key);
  },
  async reserveOperation(){return budget},
  async markVerified(owner,part){
   const saved=table.get(owner+part.audioId+part.index);
   if(!saved||saved.sha256!==part.sha256||saved.size!==part.size)return false;
   saved.verified=true;return true;
  },
  async listParts(owner,audioId){
   return [...table].filter(([key])=>key.startsWith(owner+audioId))
    .map(([key,row])=>({index:Number(key.slice(-1)),...row})).sort((a,b)=>a.index-b.index);
  }
 };
 return {store,setBudget:value=>budget=value};
}
async function call(handler,owner,action,body={}){
 const res=response();
 await handler({owner,method:action==='audioStatus'?'GET':'POST',
  url:new URL('https://budao.org/api/my-grass-cloud?action='+action+'&audioId='+AUDIO+'&index=0'),
  body:{action,...body},response:res});
 return res;
}
test('voice cloud disabled by default including Preview and cannot access reserve or signing',async()=>{
 let calls=0;
 const h=makeHandler({gate:()=>false,store:{reservePart:async()=>{calls++}},sign:()=>{calls++}});
 const result=await call(h,OWNER,'audioLease',{operation:'upload',audioId:AUDIO,index:0,size:100,sha256:SHA});
 assert.equal(result.code,503);assert.equal(result.body.reason,'audio_cloud_disabled');assert.equal(calls,0);
 assert.equal(enabled({VERCEL_ENV:'production',MY_GRASS_CLOUD_ENABLED:'1'}),false);
 assert.equal(enabled({VERCEL_ENV:'preview',MY_GRASS_CLOUD_ENABLED:'1',MY_GRASS_CLOUD_REGION_APPROVED:'1',MY_GRASS_CLOUD_LEGAL_REVIEWED:'1',MY_GRASS_AUDIO_STORE_APPROVED:'1'}),false);
});
test('owner isolated upload lease, wrong bytes rejected, HEAD verifies before GET',async()=>{
 const {store}=fixture();
 let headCount=0;
 const h=makeHandler({gate:()=>true,store,sign:fakeSign,fetchImpl:async(url,options)=>{
  assert.equal(url,'https://synthetic.r2.invalid/no-real-object');
  assert.equal(options.method,'HEAD');headCount++;
  return {ok:true,headers:{get:k=>k==='content-length'?'100':
   k==='x-amz-checksum-sha256'?Buffer.from(SHA,'hex').toString('base64'):null}};
 }});
 let r=await call(h,OWNER,'audioLease',{operation:'upload',audioId:AUDIO,index:0,size:100,sha256:SHA});
 assert.equal(r.code,200);assert.equal(r.body.method,'PUT');
 assert.equal(r.headers['cache-control'],'no-store');
 r=await call(h,OTHER,'audioStatus');assert.equal(r.body.verified,false);
 r=await call(h,OWNER,'audioLease',{operation:'download',audioId:AUDIO,index:0});
 assert.equal(r.code,404);
 r=await call(h,OWNER,'audioLease',{operation:'upload',audioId:AUDIO,index:0,size:101,sha256:BAD});
 assert.equal(r.code,409);
 r=await call(h,OWNER,'audioVerify',{audioId:AUDIO,index:0});
 assert.equal(r.code,200);assert.equal(headCount,1);
 r=await call(h,OTHER,'audioVerify',{audioId:AUDIO,index:0});assert.equal(r.code,404);
 r=await call(h,OWNER,'audioLease',{operation:'download',audioId:AUDIO,index:0});
 assert.equal(r.code,200);assert.equal(r.body.method,'GET');
 assert.equal(r.body.sha256,SHA);
 r=await call(h,OWNER,'audioStatus');assert.equal(r.body.verified,true);
});
test('audio manifest only completes when all declared encrypted chunks verified',async()=>{
 const {store}=fixture();
 const h=makeHandler({gate:()=>true,store,sign:fakeSign,fetchImpl:async()=>({
  ok:true,headers:{get:k=>k==='content-length'?'100':k==='x-amz-checksum-sha256'?Buffer.from(SHA,'hex').toString('base64'):null}
 })});
 const part={operation:'upload',audioId:AUDIO,index:0,size:100,sha256:SHA};
 await call(h,OWNER,'audioLease',part);
 let r=await call(h,OWNER,'audioCommit',{audioId:AUDIO,originalSha256:BAD,parts:[{index:0,size:100,sha256:SHA}]});
 assert.equal(r.code,409);
 await call(h,OWNER,'audioVerify',{audioId:AUDIO,index:0});
 r=await call(h,OWNER,'audioCommit',{audioId:AUDIO,originalSha256:BAD,parts:[{index:0,size:100,sha256:SHA}]});
 assert.equal(r.code,200);assert.equal(r.body.verified,true);
 assert.equal(r.body.originalSha256,BAD);
 r=await call(h,OWNER,'audioCommit',{audioId:AUDIO,originalSha256:BAD,parts:[{index:0,size:100,sha256:BAD}]});
 assert.equal(r.code,409);
});
test('HEAD mismatch and operation exhaustion fail closed without marking any part verified',async()=>{
 const {store,setBudget}=fixture();
 const h=makeHandler({gate:()=>true,store,sign:fakeSign,fetchImpl:async()=>({
  ok:true,headers:{get:k=>k==='content-length'?'999':null}
 })});
 await call(h,OWNER,'audioLease',{operation:'upload',audioId:AUDIO,index:0,size:100,sha256:SHA});
 let r=await call(h,OWNER,'audioVerify',{audioId:AUDIO,index:0});
 assert.equal(r.code,409);
 assert.equal((await store.getPart(OWNER,AUDIO,0)).verified,false);
 setBudget(false);
 r=await call(h,OWNER,'audioLease',{operation:'upload',audioId:AUDIO,index:1,size:100,sha256:SHA});
 assert.equal(r.code,429);
});
test('synthetic PostgreSQL audio quota migration caps per owner and rejects malformed records',async()=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE TABLE pasture_users(id uuid PRIMARY KEY);');
  await db.exec(fs.readFileSync(require.resolve('../db/migrations/my-grass-cloud-phase1.sql'),'utf8'));
  await db.exec(fs.readFileSync(require.resolve('../db/migrations/my-grass-cloud-audio-parts.sql'),'utf8'));
  await db.query('INSERT INTO pasture_users(id) VALUES ($1),($2)',[OWNER,OTHER]);
  for(const owner of [OWNER,OTHER]){
   await db.query('INSERT INTO my_grass_cloud_vaults(owner_id,salt_b64,verify_nonce_b64,verify_ciphertext_b64,verify_sha256) VALUES($1,$2,$3,$4,$5)',
    [owner,'a'.repeat(24),'b'.repeat(16),'c'.repeat(40),'f'.repeat(64)]);
  }
  await db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes) VALUES($1,$2,0,$3,2097168)',[OWNER,AUDIO,SHA]);
  let r=await db.query('SELECT verified,size_bytes FROM my_grass_cloud_audio_parts WHERE owner_id=$1',[OWNER]);
  assert.equal(r.rows[0].verified,false);assert.equal(r.rows[0].size_bytes,2097168);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes) VALUES($1,$2,16,$3,100)',[OWNER,AUDIO,SHA]));
  // 19 more unique audio IDs with two-MiB reservations exceed 40MiB owner cap.
  for(let i=1;i<20;i++){
   const audio='00000000-0000-0000-0000-'+i.toString(16).padStart(12,'0');
   await db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes) VALUES($1,$2,0,$3,2097168)',
    [OWNER,audio,SHA]);
  }
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes) VALUES($1,$2,0,$3,2097168)',
   [OWNER,'00000000-0000-0000-0000-999999999999',SHA]),/my_grass_audio_owner_quota/);
  const otherRow=await db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes) VALUES($1,$2,0,$3,100) RETURNING size_bytes',[OTHER,AUDIO,SHA]);
  assert.equal(otherRow.rows[0].size_bytes,100);
  for(let n=0;n<2;n++)await db.query("INSERT INTO my_grass_cloud_r2_ops(month_start,reserved_count) VALUES('2026-12-01',1) ON CONFLICT(month_start) DO UPDATE SET reserved_count=my_grass_cloud_r2_ops.reserved_count+1 WHERE my_grass_cloud_r2_ops.reserved_count<100000 RETURNING reserved_count");
  r=await db.query("SELECT reserved_count FROM my_grass_cloud_r2_ops WHERE month_start='2026-12-01'");
  assert.equal(r.rows[0].reserved_count,2);
 }finally{await db.close()}
});
