'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const DB=require('../my-grass-cloud-idb-v1.js');
const Cloud=require('../my-grass-cloud-v1.js');
const Sync=require('../my-grass-cloud-sync-v1.js');
const OWNER='11111111-2222-3333-4444-555555555555';
const OTHER='99999999-2222-3333-4444-555555555555';
const ID='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const AUDIO='bbbbbbbb-cccc-dddd-eeee-ffffffffffff';
const PHRASE='my synthetic voice-cloud long passphrase 2026';
class MemoryIDB {
 constructor(){this.databases=new Map()}
 open(name,version){
  const request={result:null,error:null};
  setImmediate(()=>{
   let db=this.databases.get(name),newDb=false;
   if(!db){db=new MemoryDB();this.databases.set(name,db);newDb=true}
   request.result=db;
   if(newDb)request.onupgradeneeded?.();
   request.onsuccess?.();
  });
  return request;
 }
}
class MemoryDB {
 constructor(){this.tables=new Map();this.objectStoreNames={contains:name=>this.tables.has(name)}}
 createObjectStore(name,{keyPath}){this.tables.set(name,{keyPath,data:new Map()})}
 transaction(names,mode){return new MemoryTransaction(this,names,mode)}
 close(){}
}
class MemoryTransaction {
 constructor(db,names,mode){
  this.db=db;this.mode=mode;this.pending=0;this.complete=false;this.aborted=false;
  this.slices=new Map(names.map(n=>{
   const v=db.tables.get(n);if(!v)throw Error('missing store '+n);
   return [n,{keyPath:v.keyPath,data:new Map([...v.data].map(([k,r])=>[k,structuredClone(r)]))}];
  }));
  setImmediate(()=>this.finishMaybe());
 }
 objectStore(name){
  const table=this.slices.get(name);
  if(!table)throw Error('unknown store');
  const operation=(type,value)=>{
   if(this.complete||this.aborted)throw Error('inactive transaction');
   if(this.mode!=='readwrite'&&(type==='add'||type==='put'))throw Error('readonly');
   this.pending++;
   const req={result:null,error:null};
   setImmediate(()=>{
    if(this.aborted)return;
    try{
     if(type==='get')req.result=structuredClone(table.data.get(value));
     if(type==='getAll')req.result=[...table.data.values()].map(x=>structuredClone(x));
     if(type==='add'||type==='put'){
      const key=value[table.keyPath];
      if(type==='add'&&table.data.has(key))throw Error('ConstraintError');
      table.data.set(key,structuredClone(value));req.result=key;
     }
     req.onsuccess?.();
    }catch(e){
     req.error=e;req.onerror?.();this.error=e;this.abort();return;
    }finally{this.pending--;this.finishMaybe()}
   });
   return req;
  };
  return {get:v=>operation('get',v),getAll:()=>operation('getAll'),add:v=>operation('add',v),
   put:v=>operation('put',v)};
 }
 finishMaybe(){
  if(this.pending||this.aborted||this.complete)return;
  setImmediate(()=>{
   if(this.pending||this.aborted||this.complete)return;
   this.complete=true;
   if(this.mode==='readwrite')for(const [name,slice] of this.slices)
    this.db.tables.get(name).data=new Map([...slice.data].map(([k,v])=>[k,structuredClone(v)]));
   this.oncomplete?.();
  });
 }
 abort(){if(this.complete||this.aborted)return;this.aborted=true;setImmediate(()=>this.onabort?.())}
}
function adapter(db,owner=OWNER){
 let active=owner;
 const local=DB.makeAdapter({indexedDB:db,owner,ownerIsCurrent:()=>active});
 return {...local,setActive:o=>active=o,close:local.close};
}
function transport(vault){
 const remote=new Map();
 return {
  async status(){return {vault}},
  async list(){return {records:[...remote.values()].map(({recordId,kind,revision,sha256,deleted})=>({recordId,kind,revision,sha256,deleted:false})),nextCursor:null}},
  async get(id){return {...remote.get(id)}},
  async commit(record){
   const present=remote.get(record.recordId),expected=present?.revision||0;
   if(record.expectedRevision!==expected){const e=Error('conflict');e.status=409;throw e}
   const revision=expected+1;remote.set(record.recordId,{...record,revision});return {revision};
  }
 };
}
test('browser IndexedDB adapter keeps local edits and cloud revision acknowledgements atomic',async()=>{
 const db=new MemoryIDB(),local=adapter(db);
 const rev=await local.edit({recordId:ID,kind:'folio',data:{reflection:'first'}});
 assert.equal(rev,1);
 assert.equal((await local.read(ID)).dirty,true);
 assert.equal(await local.markSynced({recordId:ID,expectedLocalVersion:999,revision:1,sha256:'a'.repeat(64)}),false);
 assert.equal((await local.read(ID)).dirty,true);
 assert.equal(await local.markSynced({recordId:ID,expectedLocalVersion:1,revision:1,sha256:'a'.repeat(64)}),true);
 await assert.rejects(local.edit({recordId:ID,kind:'folio',data:{reflection:'stale'},expectedLocalVersion:999}),/已被其他编辑更新/);
 assert.equal((await local.read(ID)).data.reflection,'first');
 const next=await local.edit({recordId:ID,kind:'folio',data:{reflection:'second'},expectedLocalVersion:1});
 assert.equal(next,2);assert.equal((await local.read(ID)).baseRevision,1);
});
test('pull from cloud refuses stale local version; transaction abort leaves original intact',async()=>{
 const local=adapter(new MemoryIDB());
 const rev=await local.edit({recordId:ID,kind:'folio',data:{draft:'personal'}});
 await assert.rejects(local.stageRemote({recordId:ID,kind:'folio',data:{draft:'cloud'},
  revision:2,sha256:'b'.repeat(64),expectedLocalVersion:rev}),/不能覆盖/);
 assert.equal((await local.read(ID)).data.draft,'personal');
 await assert.rejects(local.stageRemote({recordId:ID,kind:'folio',data:{draft:'cloud'},
  revision:2,sha256:'b'.repeat(64),expectedLocalVersion:null}),/不能覆盖/);
});
test('resident identities are isolated; switching login fails closed',async()=>{
 const db=new MemoryIDB(),a=adapter(db),b=adapter(db,OTHER);
 await a.edit({recordId:ID,kind:'folio',data:{secret:'A'}});
 assert.equal(await b.read(ID),null);
 a.setActive(OTHER);
 await assert.rejects(a.read(ID),/登录身份发生变化/);
 await assert.rejects(a.edit({recordId:AUDIO,kind:'folio',data:{x:1}}),/登录身份发生变化/);
 assert.equal(await b.read(ID),null);
});
test('durable encrypted checkpoint cannot be overwritten and local voice restores only once',async()=>{
 const local=adapter(new MemoryIDB()),journal=local.audioJournal;
 const checkpoint={owner:OWNER,audioId:AUDIO,originalSha256:'c'.repeat(64),chunks:[{index:0,nonce:'xxx',ciphertext:'yyy'}]};
 assert.equal(await journal.save(AUDIO,checkpoint),true);
 await assert.rejects(journal.save(AUDIO,checkpoint),/禁止替换/);
 assert.deepEqual(await journal.load(AUDIO),checkpoint);
 assert.equal(await journal.markUploaded(AUDIO,{originalSha256:'d'.repeat(64),manifest:{audioId:AUDIO,owner:OWNER}}),false);
 assert.equal(await journal.markUploaded(AUDIO,{originalSha256:'c'.repeat(64),manifest:{audioId:AUDIO,owner:OWNER}}),true);
 const original=new Uint8Array([0,1,2,255,0,9]);
 assert.equal(await local.saveIfAbsent(AUDIO,{bytes:original,mimeType:'audio/webm',originalSha256:'f'.repeat(64)}),true);
 assert.equal(await local.saveIfAbsent(AUDIO,{bytes:new Uint8Array([5]),mimeType:'audio/webm',originalSha256:'e'.repeat(64)}),false);
 assert.deepEqual([...((await local.readOriginal(AUDIO)).bytes)],[...original].flat());
});
test('two simulated browsers sync via same encrypted cloud without sharing IndexedDB or cleartext',async()=>{
 const {key,descriptor}=await Cloud.createVault({owner:OWNER,passphrase:PHRASE});
 const phoneKey=await Cloud.unlockVault({owner:OWNER,passphrase:PHRASE,descriptor});
 const mac=adapter(new MemoryIDB()),phone=adapter(new MemoryIDB()),remote=transport(descriptor);
 await mac.edit({recordId:ID,kind:'folio',data:{scripture:'Mark 10:32',privateNote:'synthetic example'}});
 let outcome=await Sync.syncOnce({owner:OWNER,key,local:mac,transport:remote});
 assert.deepEqual(outcome.uploaded,[ID]);assert.equal(outcome.originalVoiceSynced,false);
 outcome=await Sync.syncOnce({owner:OWNER,key:phoneKey,local:phone,transport:remote});
 assert.deepEqual(outcome.downloaded,[ID]);assert.equal((await phone.read(ID)).data.privateNote,'synthetic example');
 assert.equal((await phone.read(ID)).dirty,false);
 const before=await mac.read(ID);
 await mac.edit({recordId:ID,kind:'folio',data:{privateNote:'Mac'} ,expectedLocalVersion:before.localVersion});
 const p=await phone.read(ID);
 await phone.edit({recordId:ID,kind:'folio',data:{privateNote:'Phone'},expectedLocalVersion:p.localVersion});
 await Sync.syncOnce({owner:OWNER,key,local:mac,transport:remote});
 const conflict=await Sync.syncOnce({owner:OWNER,key:phoneKey,local:phone,transport:remote});
 assert.deepEqual(conflict.conflicts,[ID]);
 assert.equal((await phone.read(ID)).data.privateNote,'Phone');
});

test('legacy archive stages all encrypted-ready records in one transaction, retry is idempotent',async()=>{
 const local=adapter(new MemoryIDB());
 const a={recordId:ID,kind:'folio',data:{type:'old-entry'}};
 const b={recordId:AUDIO,kind:'insight',data:{type:'old-note'}};
 const c={recordId:'cccccccc-dddd-8eee-8fff-111111111111',kind:'folio',data:{type:'old-draft'}};
 const first=await local.stageLegacyImport({records:[a,b,c]});
 assert.deepEqual(first,{imported:3,unchanged:0,ready:3});
 assert.equal((await local.read(ID)).dirty,true);
 assert.equal((await local.read(ID)).baseRevision,0);
 const again=await local.stageLegacyImport({records:[a,b,c]});
 assert.deepEqual(again,{imported:0,unchanged:3,ready:3});
 assert.equal((await local.read(ID)).localVersion,1);
});
test('legacy import aborts entire transaction when one record already differs',async()=>{
 const local=adapter(new MemoryIDB());
 const a={recordId:ID,kind:'folio',data:{type:'newer'}};const third='cccccccc-dddd-8eee-8fff-111111111111';
 await local.edit(a);
 await assert.rejects(local.stageLegacyImport({records:[
  {recordId:AUDIO,kind:'folio',data:{note:'must not appear'}},
  {recordId:ID,kind:'folio',data:{type:'old'}},
  {recordId:third,kind:'folio',data:{draft:'must not appear'}}
 ]}),/冲突/);
 assert.equal(await local.read(AUDIO),null);
 assert.equal(await local.read(third),null);
 assert.deepEqual((await local.read(ID)).data,{type:'newer'});
});
test('legacy import refuses to overwrite a previously synced cloud item',async()=>{
 const local=adapter(new MemoryIDB()),extra='cccccccc-dddd-8eee-8fff-111111111111';
 await local.stageLegacyImport({records:[
  {recordId:ID,kind:'folio',data:{type:'old'}},
  {recordId:AUDIO,kind:'folio',data:{type:'other'}},
  {recordId:extra,kind:'folio',data:{type:'draft'}}
 ]});
 assert.equal(await local.markSynced({recordId:ID,expectedLocalVersion:1,revision:1,sha256:'a'.repeat(64)}),true);
 await assert.rejects(local.stageLegacyImport({records:[
  {recordId:ID,kind:'folio',data:{type:'old'}},
  {recordId:AUDIO,kind:'folio',data:{type:'other'}},
  {recordId:extra,kind:'folio',data:{type:'draft'}}
 ]}),/冲突/);
 assert.equal((await local.read(ID)).baseRevision,1);
});
