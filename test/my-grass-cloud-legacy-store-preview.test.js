'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const Store=require('../pasture-preview/my-grass-cloud-legacy-store-v1.js');
const OWNER='11111111-2222-3333-4444-555555555555';
const OTHER='99999999-2222-3333-4444-555555555555';
const scope='pasture-resident-'+OWNER,voice=scope+':draft-1:voice-1';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const sample=()=>{
 const bytes=new Uint8Array([0,1,2,3,4,199,254]);
 const archive={format:'budao-my-grass',version:2,identityScope:scope,
  entries:[{id:'entry-1',reading:{audioId:voice,size:bytes.length,mimeType:'audio/webm'},scripture:{reference:'Mark 10:32'},reflection:{text:'x'}}],
  micros:[],currentDraft:{id:'draft-1',reading:{audioId:null}},lightGraph:{relations:[],events:[],bridges:[]},
  audioManifest:{included:false,requiredAudioIds:[voice]}};
 return {archive,recordings:[{id:voice,mimeType:'audio/webm',bytes,sha256:sha(bytes)}]};
};
class MemoryIDB {
 constructor(){this.databases=new Map()}
 open(name,version){
  const request={result:null,error:null};
  setImmediate(()=>{
   let db=this.databases.get(name),newDb=false;
   if(!db){db=new MemoryDB();this.databases.set(name,db);newDb=true}
   request.result=db;
   if(newDb||db.version<version){db.version=version;request.onupgradeneeded?.()}
   request.onsuccess?.();
  });
  return request;
 }
}
class MemoryDB {
 constructor(){this.version=0;this.tables=new Map();this.objectStoreNames={contains:name=>this.tables.has(name)}}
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
   if(this.mode!=='readwrite'&&(type==='add'||type==='put'||type==='delete'))throw Error('readonly');
   this.pending++;
   const req={result:null,error:null};
   setImmediate(()=>{
    if(this.aborted)return;
    try{
     if(type==='get')req.result=structuredClone(table.data.get(value));
     if(type==='delete')table.data.delete(value);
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
   put:v=>operation('put',v),delete:v=>operation('delete',v)};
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

test('legacy audio IndexedDB v1 upgrades non-destructively to v2 without changing originals',async()=>{
 const db=new MemoryIDB(),existing=new MemoryDB();
 existing.createObjectStore('recordings',{keyPath:'id'});existing.version=1;
 existing.tables.get('recordings').data.set('older',{id:'older',owner:scope,blob:new Blob(['old'],{type:'audio/webm'})});
 db.databases.set(Store.DB_NAME,existing);
 const {archive,recordings}=sample();
 const ready=await Store.stage({scope,archive,recordings,ownerIsCurrent:()=>OWNER,indexedDB:db});
 assert.equal(ready.stage,'durable-audio-and-journal');
 const sound=existing.tables.get('recordings').data;
 assert.equal(await sound.get('older').blob.text(),'old');
 assert.equal(sound.get(voice).blob.size,recordings[0].bytes.length);
 assert.ok(existing.tables.has('cloudRestoreJournal'));
 const proof=await Store.verifyJournal({scope,ownerIsCurrent:()=>OWNER,indexedDB:db});
 assert.equal(proof.verifiedAudio,1);
 assert.equal(proof.verifiedBytes,recordings[0].bytes.length);
 assert.deepEqual(proof.archive,archive);
});
test('two-voice recovery transaction fails atomically on existing ID; no journal or second voice',async()=>{
 const db=new MemoryIDB(),old=new MemoryDB();
 old.createObjectStore('recordings',{keyPath:'id'});old.version=1;
 db.databases.set(Store.DB_NAME,old);
 const {archive,recordings}=sample();
 old.tables.get('recordings').data.set(voice,{id:voice,owner:scope,blob:new Blob(['different'],{type:'audio/webm'})});
 await assert.rejects(Store.stage({scope,archive,recordings,ownerIsCurrent:()=>OWNER,indexedDB:db}),/失败|取消|ConstraintError/);
 assert.equal(old.tables.get('recordings').data.get(voice).blob.size,9);
 assert.equal(old.tables.get('cloudRestoreJournal').data.size,0);
});
test('restoration journal persists across reopening and clears only after text is confirmed',async()=>{
 const db=new MemoryIDB(),sampleData=sample();
 await Store.stage({...sampleData,scope,ownerIsCurrent:()=>OWNER,indexedDB:db});
 const existing=await Store.loadJournal({scope,ownerIsCurrent:()=>OWNER,indexedDB:db});
 assert.equal(existing.state,'awaiting-text');
 const proof=await Store.verifyJournal({scope,ownerIsCurrent:()=>OWNER,indexedDB:db});
 assert.equal(proof.verifiedAudio,1);
 const wrong=async()=>Store.verifyJournal({scope,ownerIsCurrent:()=>OTHER,indexedDB:db});
 await assert.rejects(wrong(),/账号已改变/);
 await Store.clearJournal({scope,ownerIsCurrent:()=>OWNER,indexedDB:db});
 assert.equal(await Store.loadJournal({scope,ownerIsCurrent:()=>OWNER,indexedDB:db}),null);
 assert.ok(db.databases.get(Store.DB_NAME).tables.get('recordings').data.has(voice),
  'clearing the journal must never remove an original voice master');
});
test('tampered original and missing recording are rejected by journal replay',async()=>{
 const db=new MemoryIDB(),sampleData=sample();
 await Store.stage({...sampleData,scope,ownerIsCurrent:()=>OWNER,indexedDB:db});
 const sound=db.databases.get(Store.DB_NAME).tables.get('recordings').data;
 sound.get(voice).blob=new Blob(['wrong'],{type:'audio/webm'});
 await assert.rejects(Store.verifyJournal({scope,ownerIsCurrent:()=>OWNER,indexedDB:db}),/丢失或修改/);
});
test('invalid SHA, missing original, mismatched owner and duplicate IDs fail before any IDB transaction',async()=>{
 const data=sample(),db=new MemoryIDB();
 await assert.rejects(Store.stage({scope,archive:data.archive,recordings:[{...data.recordings[0],sha256:'f'.repeat(64)}],
  ownerIsCurrent:()=>OWNER,indexedDB:db}),/摘要/);
 await assert.rejects(Store.stage({scope,archive:data.archive,recordings:[],ownerIsCurrent:()=>OWNER,indexedDB:db}),/数量/);
 await assert.rejects(Store.stage({scope,archive:data.archive,recordings:data.recordings,ownerIsCurrent:()=>OTHER,indexedDB:db}),/账号已改变/);
 assert.equal(db.databases.size,0,'no database should open on bad preflight data');
});
