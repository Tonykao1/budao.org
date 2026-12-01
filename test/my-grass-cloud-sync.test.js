'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Cloud=require('../my-grass-cloud-v1.js');
const Sync=require('../my-grass-cloud-sync-v1.js');
const OWNER='11111111-2222-3333-4444-555555555555';
const ID='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const SECRET='synthetic-only long passphrase for cloud test';
function localAdapter(initial=[]){
 const store=new Map(initial.map(r=>[r.recordId,{...r}]));
 return {
  async listMetadata(){return [...store.values()].map(r=>({recordId:r.recordId,dirty:r.dirty,baseRevision:r.baseRevision,localVersion:r.localVersion,sha256:r.sha256}))},
  async read(id){const r=store.get(id);return r?{...r}:null},
  async stageRemote({recordId,kind,data,revision,sha256,expectedLocalVersion}){
   const cur=store.get(recordId);
   if(cur&&cur.localVersion!==expectedLocalVersion)throw Error('local conflict');
   store.set(recordId,{recordId,kind,data,dirty:false,baseRevision:revision,localVersion:(cur?.localVersion||0)+1,sha256});
  },
  async markSynced({recordId,expectedLocalVersion,revision,sha256}){
   const r=store.get(recordId);if(!r||r.localVersion!==expectedLocalVersion)return false;
   r.dirty=false;r.baseRevision=revision;r.sha256=sha256;return true;
  },
  edit(id,newData){
   const r=store.get(id);if(!r)throw Error('not found');
   r.data=newData;r.dirty=true;r.localVersion++;
  }
 };
}
function transport(vault){
 const store=new Map();
 return {
  async status(){return {ok:true,vault}},
  async list(){return {records:[...store.values()].map(({recordId,kind,revision,sha256,deleted})=>({recordId,kind,revision,sha256,deleted:false})),nextCursor:null}},
  async get(id){return {...store.get(id)}},
  async commit(item){
   const row=store.get(item.recordId),expected=row?.revision||0;
   if(item.expectedRevision!==expected){const e=new Error('revision conflict');e.status=409;throw e}
   const revision=expected+1;store.set(item.recordId,{...item,revision});
   return {revision};
  }
 };
}
test('Mac to cloud to phone: private record encrypted, decrypted and revision acknowledged',async()=>{
 const {key,descriptor}=await Cloud.createVault({owner:OWNER,passphrase:SECRET});
 const phoneKey=await Cloud.unlockVault({owner:OWNER,passphrase:SECRET,descriptor});
 const mac=localAdapter([{recordId:ID,kind:'folio',data:{reflection:'synthetic notes'},dirty:true,baseRevision:0,localVersion:1}]);
 const phone=localAdapter(),remote=transport(descriptor);
 const first=await Sync.syncOnce({owner:OWNER,key,local:mac,transport:remote});
 assert.deepEqual(first.uploaded,[ID]);assert.equal(first.textRecordsComplete,true);assert.equal(first.originalVoiceSynced,false);
 const second=await Sync.syncOnce({owner:OWNER,key:phoneKey,local:phone,transport:remote});
 assert.deepEqual(second.downloaded,[ID]);assert.equal(second.originalVoiceSynced,false);
 assert.deepEqual((await phone.read(ID)).data,{reflection:'synthetic notes'});
 assert.equal((await phone.read(ID)).baseRevision,1);
});
test('concurrent devices never last-write-win; conflicting local text is preserved',async()=>{
 const {key,descriptor}=await Cloud.createVault({owner:OWNER,passphrase:SECRET});
 const mac=localAdapter([{recordId:ID,kind:'folio',data:{x:'first'},dirty:true,baseRevision:0,localVersion:1}]);
 const phone=localAdapter(),remote=transport(descriptor);
 await Sync.syncOnce({owner:OWNER,key,local:mac,transport:remote});
 await Sync.syncOnce({owner:OWNER,key,local:phone,transport:remote});
 mac.edit(ID,{x:'mac edit'});phone.edit(ID,{x:'phone edit'});
 await Sync.syncOnce({owner:OWNER,key,local:mac,transport:remote});
 const conflict=await Sync.syncOnce({owner:OWNER,key,local:phone,transport:remote});
 assert.deepEqual(conflict.conflicts,[ID]);
 assert.deepEqual((await phone.read(ID)).data,{x:'phone edit'});
 assert.equal((await phone.read(ID)).dirty,true);
});
test('failed upload retains dirty item for retry rather than falsely marking synced',async()=>{
 const {key,descriptor}=await Cloud.createVault({owner:OWNER,passphrase:SECRET});
 const mac=localAdapter([{recordId:ID,kind:'insight',data:{x:'unsent'},dirty:true,baseRevision:0,localVersion:1}]);
 const remote=transport(descriptor);
 remote.commit=async()=>{throw Error('network unavailable')};
 await assert.rejects(Sync.syncOnce({owner:OWNER,key,local:mac,transport:remote}),/network unavailable/);
 assert.equal((await mac.read(ID)).dirty,true);
});
test('HTTP transport only uses same-origin, cookie-bound no-store API and no automatic start',async()=>{
 const calls=[];
 const mockFetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({ok:true,vault:{version:1},records:[]})}};
 const client=Sync.httpTransport({fetchImpl:mockFetch});
 await client.status();await client.list();await client.commit({recordId:ID,kind:'folio',expectedRevision:0,nonce:'x'});
 assert.equal(calls.length,3);
 assert.ok(calls.every(c=>c.url.startsWith('/api/my-grass-cloud')));
 assert.ok(calls.every(c=>c.options.credentials==='same-origin'&&c.options.cache==='no-store'));
 assert.equal(calls[2].options.method,'POST');
 assert.throws(()=>Sync.httpTransport({fetchImpl:mockFetch,endpoint:'https://evil.example'}),/同源/);
});
test('wrong unlocked vault key is rejected before any attempted push',async()=>{
 const good=await Cloud.createVault({owner:OWNER,passphrase:SECRET});
 const bad=await Cloud.createVault({owner:OWNER,passphrase:'different synthetic passphrase 2026'});
 const local=localAdapter([{recordId:ID,kind:'folio',data:{x:'never upload'},dirty:true,baseRevision:0,localVersion:1}]);
 const remote=transport(good.descriptor);
 let commits=0;
 remote.commit=async()=>{commits++;throw Error('must not be reached')};
 await assert.rejects(Sync.syncOnce({owner:OWNER,key:bad.key,local,transport:remote}),/密钥错误|身份不一致/);
 assert.equal(commits,0);
 assert.equal((await local.read(ID)).dirty,true);
});
