'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const Grass=require('../my-grass-cloud-v1.js');
const Domain=require('../api/_security/my-grass-cloud-domain.js');
const handler=require('../api/_security/my-grass-cloud-handler.js')._test.makeHandler;
const fs=require('node:fs');
const OWNER='11111111-2222-3333-4444-555555555555';
const FOREIGN='99999999-2222-3333-4444-555555555555';
const ID='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const OTHER='bbbbbbbb-cccc-dddd-eeee-ffffffffffff';
const PHRASE='safe synthetic test passphrase 2026';
function response(){
 return {code:0,headers:{},body:null,setHeader(k,v){this.headers[k.toLowerCase()]=v},
  status(n){this.code=n;return this},json(value){this.body=value;return this}};
}
function request(method,action,body,origin='https://budao.org'){
 return {method,url:'/api/my-grass-cloud?'+new URLSearchParams({action}),headers:{origin,host:'budao.org','content-type':'application/json'},body};
}
function fakeStore(){
 let vault=null;const records=new Map();
 return {
  async vaultForOwner(){return vault},
  async initializeVault(_,v){if(vault)return false;vault={version:1,...v};return true},
  async listRecords(){return {records:[...records.values()].map(({recordId,revision,kind,sha256,deleted})=>({recordId,revision,kind,sha256,deleted})),nextCursor:null}},
  async getRecord(_,id){return records.get(id)||null},
  async commit(_,r){
   const current=records.get(r.recordId);
   if(current?(current.revision!==r.expectedRevision||current.deleted):r.expectedRevision!==0)return null;
   const revision=current?current.revision+1:1;
   records.set(r.recordId,{...r,revision,deleted:false});
   return {revision,updatedAt:'2026-12-02T00:00:00Z'};
  },
  async tombstone(_,r){
   const current=records.get(r.recordId);
   if(!current||current.revision!==r.expectedRevision||current.deleted)return null;
   records.set(r.recordId,{...current,deleted:true,revision:current.revision+1});
   return {revision:current.revision+1,updatedAt:'2026-12-02T00:00:00Z'};
  }
 };
}
test('two devices unlock same E2E vault, exchange exact private record, never expose plaintext',async()=>{
 const {key,descriptor}=await Grass.createVault({owner:OWNER,passphrase:PHRASE});
 const otherKey=await Grass.unlockVault({owner:OWNER,passphrase:PHRASE,descriptor});
 const data={scripture:'Mark 10:32',reflection:'synthetic private reflection',history:[1,2,3]};
 const sealed=await Grass.sealRecord({key,owner:OWNER,id:ID,kind:'folio',data});
 assert.ok(!JSON.stringify(sealed).includes(data.reflection));
 assert.deepEqual(await Grass.openRecord({key:otherKey,owner:OWNER,record:sealed}),data);
 await assert.rejects(Grass.unlockVault({owner:OWNER,passphrase:'invalid very long password',descriptor}),/密钥错误|不一致/);
 await assert.rejects(Grass.openRecord({key:otherKey,owner:FOREIGN,record:sealed}),/身份不一致|密钥错误/);
 assert.equal(descriptor.verifyCiphertext.includes(PHRASE),false);
});
test('AES-GCM audio chunk survives cross-device decryption and refuses corrupted bytes',async()=>{
 const {key,descriptor}=await Grass.createVault({owner:OWNER,passphrase:PHRASE});
 const otherKey=await Grass.unlockVault({owner:OWNER,passphrase:PHRASE,descriptor});
 const original=crypto.randomBytes(131072);
 const packed=await Grass.sealAudioChunk({key,owner:OWNER,audioId:ID,index:0,bytes:original});
 assert.deepEqual(Buffer.from(await Grass.openAudioChunk({key:otherKey,owner:OWNER,chunk:packed})),original);
 await assert.rejects(Grass.openAudioChunk({key:otherKey,owner:FOREIGN,chunk:packed}),/密钥错误|身份不一致/);
 await assert.rejects(Grass.openAudioChunk({key:otherKey,owner:OWNER,chunk:{...packed,size:packed.size+1}}),/大小不一致/);
 await assert.rejects(Grass.sealAudioChunk({key,owner:OWNER,audioId:ID,index:0,bytes:new Uint8Array(Grass.AUDIO_CHUNK_BYTES+1)}),/长度无效/);
});
test('synchronizer reports conflicts, remote deletions and never silently overwrites',()=>{
 const remote=[{recordId:ID,revision:3,sha256:'a',deleted:false},{recordId:OTHER,revision:4,deleted:true}];
 const actions=Grass.planSync([{recordId:ID,dirty:true,baseRevision:2},{recordId:OTHER,dirty:true,baseRevision:4}],remote);
 assert.deepEqual(actions.conflicts,[ID,OTHER]);assert.deepEqual(actions.push,[]);
 const next=Grass.planSync([{recordId:ID,dirty:true,baseRevision:3}],remote);
 assert.deepEqual(next.push,[{recordId:ID,expectedRevision:3}]);
 assert.deepEqual(next.remoteDeletions,[OTHER]);
 const newId='cccccccc-dddd-eeee-ffff-111111111111';
 assert.deepEqual(Grass.planSync([{recordId:newId,dirty:true,baseRevision:0}],[]).push,[{recordId:newId,expectedRevision:0}]);
 assert.deepEqual(Grass.planSync([{recordId:newId,dirty:false,baseRevision:2}],[]).localOnly,[newId]);
});
test('disabled production gate does not access auth or database and fails closed',async()=>{
 let touched=false;
 const run=handler({enabled:()=>false,identify:async()=>{touched=true;return OWNER},store:{},rateLimit:()=>true});
 const res=response();await run(request('GET','status'),res);
 assert.equal(res.code,503);assert.equal(res.body.reason,'cloud_sync_disabled');
 assert.equal(touched,false);assert.equal(res.headers['cache-control'],'no-store');
 assert.equal(Domain.featureEnabled({VERCEL_ENV:'preview',MY_GRASS_CLOUD_ENABLED:'1',MY_GRASS_CLOUD_REGION_APPROVED:'1',MY_GRASS_CLOUD_LEGAL_REVIEWED:'1'}),false);
 assert.equal(Domain.featureEnabled({VERCEL_ENV:'production',MY_GRASS_CLOUD_ENABLED:'1'}),false);
});
test('server checks same origin, authenticated resident entitlement, and strict payload',async()=>{
 const store=fakeStore(),run=handler({enabled:()=>true,identify:async()=>OWNER,store,rateLimit:()=>true});
 const {key,descriptor}=await Grass.createVault({owner:OWNER,passphrase:PHRASE});
 let res=response();await run(request('POST','ignored',{action:'initVault',vault:descriptor},'https://evil.example'),res);
 assert.equal(res.code,403);assert.equal(await store.vaultForOwner(),null);
 res=response();await handler({enabled:()=>true,identify:async()=>null,store,rateLimit:()=>true})(request('GET','status'),res);
 assert.equal(res.code,401);
 res=response();await run(request('POST','ignored',{action:'initVault',vault:descriptor}),res);
 assert.equal(res.code,201);
 res=response();await run(request('POST','ignored',{action:'initVault',vault:descriptor}),res);
 assert.equal(res.code,409);
 const ciphertext=await Grass.sealRecord({key,owner:OWNER,id:ID,kind:'folio',data:{private:'synthetic secret'}});
 res=response();await run(request('POST','ignored',{action:'commit',expectedRevision:0,...ciphertext}),res);
 assert.equal(res.code,200);assert.equal(res.body.revision,1);
 res=response();await run(request('POST','ignored',{action:'commit',expectedRevision:0,...ciphertext}),res);
 assert.equal(res.code,409);
 res=response();await run(request('POST','ignored',{action:'commit',expectedRevision:1,...ciphertext,sha256:'0'.repeat(64)}),res);
 assert.equal(res.code,400);
 res=response();await run(request('GET','list'),res);
 assert.equal(res.code,200);assert.equal(res.body.records.length,1);
 res=response();await run(request('GET','get',null),res);assert.equal(res.code,400);
 res=response();await run(request('GET','get&recordId='+ID,null),res);
 // invalid query action must not produce a record or permit mutation.
 assert.equal(res.code,400);
 res=response();await run({method:'GET',url:'/api/my-grass-cloud?action=get&recordId='+ID,headers:{host:'budao.org'}},res);
 assert.equal(res.code,200);
 assert.equal(res.body.record.ciphertext,ciphertext.ciphertext);
 res=response();await run(request('POST','ignored',{action:'tombstone',recordId:ID,expectedRevision:1}),res);
 assert.equal(res.code,200);
 res=response();await run(request('POST','ignored',{action:'commit',expectedRevision:2,...ciphertext}),res);
 assert.equal(res.code,409);
});
test('server code never accepts ownerId from request and uses existing function budget',()=>{
 const source=fs.readFileSync(require.resolve('../api/_security/my-grass-cloud-store.js'),'utf8');
 const dispatch=fs.readFileSync(require.resolve('../api/publish-route.js'),'utf8');
 const config=JSON.parse(fs.readFileSync(require.resolve('../vercel.json'),'utf8'));
 assert.doesNotMatch(source,/body\.owner|request\.body\.owner|userId\s*=\s*body/);
 assert.match(source,/owner_id=\$\{owner\}/);
 assert.match(source,/revision=\$\{item\.expectedRevision\}/);
 assert.match(dispatch,/service'\) === 'my-grass-cloud'/);
 assert.ok(config.rewrites.some(r=>r.source==='/api/my-grass-cloud'&&r.destination.includes('service=my-grass-cloud')));
 assert.doesNotMatch(fs.readFileSync(require.resolve('../my-grass-cloud-v1.js'),'utf8'),/\bfetch\s*\(|localStorage|indexedDB/);
});
