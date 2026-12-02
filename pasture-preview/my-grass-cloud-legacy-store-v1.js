/* MY GRASS CLOUD: atomic recovery of verified originals into the actual legacy
 * "budao.my-grass.v1.audio" IndexedDB database, with durable recovery journal.
 * No network; caller fetches and decrypts ALL data before invoking stage().
 */
(function(root,factory){
 'use strict';
 const api=factory(root?.BudaoGrassCloudLegacyBridge||
  (typeof require==='function'?require('./my-grass-cloud-legacy-bridge-v1.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassCloudLegacyStore=api;
})(typeof globalThis==='object'?globalThis:null,function(Bridge){
 'use strict';
 if(!Bridge)throw Error('缺少安全的旧版古卷编号验证器');
 const DB_NAME='budao.my-grass.v1.audio',DB_VERSION=2;
 const JOURNAL='cloudRestoreJournal',RECORDINGS='recordings';
 const MAX_TOTAL=64*1024*1024,MAX_VOICE=20*1024*1024;
 const te=new TextEncoder();
 function insist(test,message){if(!test)throw Error(message)}
 function cryptoProvider(){
  if(typeof globalThis==='object'&&globalThis.crypto?.subtle)return globalThis.crypto;
  if(typeof require==='function')return require('node:crypto').webcrypto;
  throw Error('无法安全核验原声摘要');
 }
 async function digest(bytes){
  const hash=await cryptoProvider().subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 function ownerOf(scope,ownerIsCurrent){
  const owner=Bridge.ownerFromScope(scope);
  insist(typeof ownerIsCurrent==='function'&&ownerIsCurrent()===owner,'牧场账号已改变');
  return owner;
 }
 function database(factory){
  insist(factory&&typeof factory.open==='function','当前设备不支持原声 IndexedDB 数据库');
  return new Promise((resolve,reject)=>{
   const req=factory.open(DB_NAME,DB_VERSION);
   req.onupgradeneeded=()=>{
    const db=req.result;
    if(!db.objectStoreNames.contains(RECORDINGS))db.createObjectStore(RECORDINGS,{keyPath:'id'});
    if(!db.objectStoreNames.contains(JOURNAL))db.createObjectStore(JOURNAL,{keyPath:'owner'});
   };
   req.onblocked=()=>reject(Error('另一窗口正在使用旧版音频库，请关闭后重试'));
   req.onerror=()=>reject(req.error||Error('无法打开本机原声音频库'));
   req.onsuccess=()=>{
    const db=req.result;
    db.onversionchange=()=>db.close();
    resolve(db);
   };
  });
 }
 function transaction(db,names,mode,run,check){
  return new Promise((resolve,reject)=>{
   let tr,done=false,result;
   const fail=error=>{
    if(done)return;done=true;
    try{tr?.abort()}catch(_){}
    reject(error||Error('原声音频数据库操作失败'));
   };
   try{
    check();
    tr=db.transaction(names,mode);
    tr.oncomplete=()=>{if(done)return;done=true;try{check();resolve(result)}catch(e){reject(e)}};
    tr.onerror=()=>fail(tr.error||Error('原声数据库写入失败'));
    tr.onabort=()=>fail(tr.error||Error('恢复原声的事务被取消，原声未部分写入'));
    const guard=fn=>event=>{
     if(done)return;
     try{check();fn(event)}catch(e){fail(e)}
    };
    run(tr,guard,v=>{result=v},fail);
   }catch(e){fail(e)}
  });
 }
 async function stage({scope,archive,recordings,ownerIsCurrent,indexedDB}){
  const owner=ownerOf(scope,ownerIsCurrent);
  const checked=Bridge.validateArchive({scope,archive}),expected=checked.voiceIds;
  insist(Array.isArray(recordings)&&recordings.length===expected.size,'原声音频数量与古卷不一致');
  const voiceMeta=[];let total=0;
  for(const row of recordings){
   ownerOf(scope,ownerIsCurrent);
   insist(typeof row?.id==='string'&&expected.has(row.id)&&
    !voiceMeta.some(x=>x.id===row.id),'原声编号重复或不属于当前古卷');
   const bytes=row.bytes instanceof Uint8Array?row.bytes:null;
   insist(bytes&&bytes.length>0&&bytes.length<=MAX_VOICE,'恢复原声音频大小无效');
   insist(typeof row.mimeType==='string'&&row.mimeType.length<=100&&
    /^audio\/[a-z0-9.+_-]+(?:;[a-z0-9=;+._-]+)?$/i.test(row.mimeType),'原声格式无效');
   total+=bytes.byteLength;
   insist(total<=MAX_TOTAL,'恢复原声超过单次最大容量');
   const sha=await digest(bytes);
   insist(sha===row.sha256,'原声母本摘要验证失败');
   voiceMeta.push({id:row.id,sha256:sha,size:bytes.length,mimeType:row.mimeType});
  }
  insist(voiceMeta.length===expected.size,'古卷原声未全部核验');
  ownerOf(scope,ownerIsCurrent);
  const db=await database(indexedDB||(typeof globalThis==='object'?globalThis.indexedDB:null));
  try{
   const status=await transaction(db,[RECORDINGS,JOURNAL],'readwrite',(tr,guard,set)=>{
    const sound=tr.objectStore(RECORDINGS),journal=tr.objectStore(JOURNAL);
    for(const row of recordings){
     sound.add({id:row.id,owner:scope,blob:new Blob([row.bytes],{type:row.mimeType}),
      createdAt:new Date().toISOString(),mimeType:row.mimeType});
    }
    journal.add({owner,scope,archive,voices:voiceMeta,createdAt:new Date().toISOString(),state:'awaiting-text'});
    set({recordings:recordings.length,bytes:total,stage:'durable-audio-and-journal'});
   },()=>ownerOf(scope,ownerIsCurrent));
   return status;
  }finally{db.close()}
 }
 async function loadJournal({scope,ownerIsCurrent,indexedDB}){
  const owner=ownerOf(scope,ownerIsCurrent),db=await database(indexedDB||(typeof globalThis==='object'?globalThis.indexedDB:null));
  try{
   const data=await transaction(db,[JOURNAL],'readonly',(tr,guard,set)=>{
    const req=tr.objectStore(JOURNAL).get(owner);
    req.onsuccess=guard(()=>set(req.result||null));
   },()=>ownerOf(scope,ownerIsCurrent));
   if(data){
    insist(data.owner===owner&&data.scope===scope&&data.state==='awaiting-text'&&
     Array.isArray(data.voices),'私人恢复日志与账号不匹配');
    const expected=Bridge.validateArchive({scope,archive:data.archive}).voiceIds;
    insist(expected.size===data.voices.length&&
     new Set(data.voices.map(v=>v.id)).size===expected.size&&
     data.voices.every(v=>expected.has(v.id)),'恢复日志的原声清单不完整');
   }
   return data;
  }finally{db.close()}
 }
 async function verifyJournal({scope,ownerIsCurrent,indexedDB}){
  const owner=ownerOf(scope,ownerIsCurrent),factory=indexedDB||(typeof globalThis==='object'?globalThis.indexedDB:null);
  const journal=await loadJournal({scope,ownerIsCurrent,indexedDB:factory});
  insist(journal,'本机没有可继续的原声恢复事务');
  const db=await database(factory);
  try{
   let total=0;
   for(const meta of journal.voices){
    ownerOf(scope,ownerIsCurrent);
    const row=await transaction(db,[RECORDINGS],'readonly',(tr,guard,set)=>{
     const req=tr.objectStore(RECORDINGS).get(meta.id);
     req.onsuccess=guard(()=>set(req.result||null));
    },()=>ownerOf(scope,ownerIsCurrent));
    insist(row?.id===meta.id&&row.owner===scope&&row.blob instanceof Blob&&
     row.blob.size===meta.size&&row.blob.type===meta.mimeType,'本机原声母本已经丢失或修改');
    const bytes=new Uint8Array(await row.blob.arrayBuffer());
    insist(await digest(bytes)===meta.sha256,'本机原声字节已变化，不能完成恢复');
    total+=bytes.length;
    insist(total<=MAX_TOTAL,'本机待恢复原声超过容量');
   }
   ownerOf(scope,ownerIsCurrent);
   return {archive:journal.archive,verifiedAudio:journal.voices.length,verifiedBytes:total};
  }finally{db.close()}
 }
 async function clearJournal({scope,ownerIsCurrent,indexedDB}){
  const owner=ownerOf(scope,ownerIsCurrent),db=await database(indexedDB||(typeof globalThis==='object'?globalThis.indexedDB:null));
  try{
   await transaction(db,[JOURNAL],'readwrite',(tr,guard,set)=>{
    tr.objectStore(JOURNAL).delete(owner);
    set(true);
   },()=>ownerOf(scope,ownerIsCurrent));
   return true;
  }finally{db.close()}
 }
 return Object.freeze({stage,loadJournal,verifyJournal,clearJournal,DB_NAME,DB_VERSION});
});
