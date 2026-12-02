/* MY GRASS CLOUD — resident-isolated, transactional browser persistence.
 * No automatic sync, network requests, or browser credentials.
 * Cleartext local drafts stay on the user's device; only encryption layer sends ciphertext.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassCloudIDB=api;
})(typeof globalThis==='object'?globalThis:null,function(){
 'use strict';
 const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const DIGEST=/^[a-f0-9]{64}$/;
 const MAX_TEXT_BYTES=24*1024,MAX_VOICE_BYTES=20*1024*1024,MAX_CHECKPOINT_BYTES=32*1024*1024;
 const STORES=Object.freeze(['records','voiceCheckpoints','audioMasters']);
 const KINDS=Object.freeze(['folio','insight','manifest']);
 function validId(id){if(typeof id!=='string'||!UUID.test(id))throw Error('档案标识无效');return id.toLowerCase()}
 function assertDigest(value){if(typeof value!=='string'||!DIGEST.test(value))throw Error('校验值无效');return value}
 function assertKind(value){if(!KINDS.includes(value))throw Error('古卷类型无效');return value}
 function assertTextData(data){
  const plain=JSON.stringify(data);
  if(plain===undefined||new TextEncoder().encode(plain).length>MAX_TEXT_BYTES)
   throw Error('古卷数据超过本机同步限制');
  return data;
 }
 function assertBytes(value){
  const bytes=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):null;
  if(!bytes||!bytes.byteLength||bytes.byteLength>MAX_VOICE_BYTES)throw Error('本机原声大小无效');
  return bytes;
 }
 function assertMime(mime){
  if(typeof mime!=='string'||mime.length>100||
   !/^audio\/[a-z0-9.+_-]+(?:;[a-z0-9=;+._-]+)?$/i.test(mime))throw Error('原声媒体格式无效');
  return mime;
 }
 function makeAdapter({owner,indexedDB,ownerIsCurrent}={}){
  const account=validId(owner);
  const factory=indexedDB||(typeof globalThis==='object'?globalThis.indexedDB:null);
  if(!factory||typeof factory.open!=='function')throw Error('浏览器缺少 IndexedDB 本机档案功能');
  if(typeof ownerIsCurrent!=='function')throw Error('必须提供当前已验证账号的身份检查');
  const name='budao.mygrass.cloud.v1.'+account;
  let dbPromise=null,closed=false;
  function check(){
   if(closed||ownerIsCurrent()!==account)throw Error('登录身份发生变化，停止读写私人档案');
  }
  function open(){
   check();
   if(dbPromise)return dbPromise;
   const pending=new Promise((resolve,reject)=>{
    let req;
    try{req=factory.open(name,1)}catch(e){reject(e);return}
    req.onupgradeneeded=()=>{
     const db=req.result;
     for(const store of STORES)if(!db.objectStoreNames.contains(store))
      db.createObjectStore(store,{keyPath:store==='records'?'recordId':'audioId'});
    };
    req.onerror=()=>reject(req.error||Error('无法开启本机云同步档案'));
    req.onblocked=()=>reject(Error('旧版牧草档案仍在使用，请关闭其他标签页'));
    req.onsuccess=()=>{
     const db=req.result;
     db.onversionchange=()=>{try{db.close()}catch(_){ }dbPromise=null;closed=true};
     try{check();resolve(db)}catch(e){try{db.close()}catch(_){ }reject(e)}
    };
   });
   dbPromise=pending.catch(e=>{dbPromise=null;throw e});
   return dbPromise;
  }
  async function tx(storeNames,mode,work){
   const db=await open();check();
   return new Promise((resolve,reject)=>{
    let tr,result,failed=false;
    const fail=error=>{
     if(failed)return;failed=true;
     reject(error||Error('本机档案事务未能提交'));
     try{tr?.abort()}catch(_){}
    };
    try{
     tr=db.transaction(storeNames,mode);
     tr.oncomplete=()=>{
      try{check();if(!failed)resolve(result)}catch(e){reject(e)}
     };
     tr.onabort=()=>fail(tr.error||Error('本机档案事务已取消'));
     tr.onerror=()=>fail(tr.error||Error('本机档案事务失败'));
     const set=v=>{result=v};
     const guard=(fn)=>function(event){
      if(failed)return;
      try{check();fn(event)}catch(e){fail(e)}
     };
     work(tr,set,guard);
    }catch(e){fail(e)}
   });
  }
  function cleanRecord(row){
   return {recordId:row.recordId,kind:row.kind,data:row.data,dirty:row.dirty,
    baseRevision:row.baseRevision,localVersion:row.localVersion,sha256:row.sha256||null,
    deleted:false};
  }
  async function listMetadata(){
   return tx(['records'],'readonly',(tr,set,guard)=>{
    const req=tr.objectStore('records').getAll();
    req.onsuccess=guard(()=>set(req.result.map(r=>({recordId:r.recordId,kind:r.kind,
     dirty:r.dirty,baseRevision:r.baseRevision,localVersion:r.localVersion,sha256:r.sha256||null}))));
   });
  }
  async function read(recordId){
   const id=validId(recordId);
   return tx(['records'],'readonly',(tr,set,guard)=>{
    const req=tr.objectStore('records').get(id);
    req.onsuccess=guard(()=>set(req.result?cleanRecord(req.result):null));
   });
  }
  async function edit({recordId,kind,data,expectedLocalVersion=null}){
   const id=validId(recordId);assertKind(kind);assertTextData(data);
   if(expectedLocalVersion!==null&&(!Number.isSafeInteger(expectedLocalVersion)||expectedLocalVersion<1))
    throw Error('本机古卷版本无效');
   return tx(['records'],'readwrite',(tr,set,guard)=>{
    const store=tr.objectStore('records'),req=store.get(id);
    req.onsuccess=guard(()=>{
     const row=req.result;
     if(row?(row.localVersion!==expectedLocalVersion):(expectedLocalVersion!==null))
      throw Error('本机古卷已被其他编辑更新，不能覆盖');
     const next={recordId:id,kind,data,dirty:true,localVersion:(row?.localVersion||0)+1,
      baseRevision:row?.baseRevision||0,sha256:row?.sha256||null};
     store.put(next);set(next.localVersion);
    });
   });
  }
  async function stageLegacyImport({records}={}){
   if(!Array.isArray(records)||records.length<3||records.length>256)
    throw Error('准备同步的历史古卷条目数量无效');
   const unique=new Set(),planned=records.map(row=>{
    const recordId=validId(row?.recordId),kind=assertKind(row?.kind),data=assertTextData(row?.data);
    if(unique.has(recordId))throw Error('古卷迁移中存在重复云端编号');
    unique.add(recordId);
    // Allow for cloud-record framing overhead before creating any local entry.
    const framed=JSON.stringify({format:'budao-cloud-record',version:1,kind,data});
    if(new TextEncoder().encode(framed).length>MAX_TEXT_BYTES)
     throw Error('单条古卷超过云端加密容量，拒绝部分迁移');
    return {recordId,kind,data};
   });
   return tx(['records'],'readwrite',(tr,set,guard)=>{
    const store=tr.objectStore('records'),req=store.getAll();
    req.onsuccess=guard(()=>{
     const current=new Map(req.result.map(r=>[r.recordId,r]));
     let imported=0,unchanged=0;
     for(const row of planned){
      const prior=current.get(row.recordId);
      if(!prior){imported++;continue}
      if(prior.kind!==row.kind||JSON.stringify(prior.data)!==JSON.stringify(row.data)||
       !prior.dirty||prior.baseRevision!==0)
       throw Error('旧古卷与已准备或已同步的本机档案存在冲突；没有覆盖任何记录');
      unchanged++;
     }
     for(const row of planned){
      if(current.has(row.recordId))continue;
      store.add({...row,dirty:true,baseRevision:0,localVersion:1,sha256:null});
     }
     set({imported,unchanged,ready:planned.length});
    });
   });
  }
  async function stageRemote({recordId,kind,data,revision,sha256,expectedLocalVersion}){
   const id=validId(recordId);assertKind(kind);assertTextData(data);assertDigest(sha256);
   if(!Number.isSafeInteger(revision)||revision<1)throw Error('云端古卷版本无效');
   if(expectedLocalVersion!==null&&(!Number.isSafeInteger(expectedLocalVersion)||expectedLocalVersion<1))
    throw Error('本机编辑基线无效');
   return tx(['records'],'readwrite',(tr,set,guard)=>{
    const store=tr.objectStore('records'),req=store.get(id);
    req.onsuccess=guard(()=>{
     const row=req.result;
     if((!row&&expectedLocalVersion!==null)||(row&&
      (row.dirty||row.localVersion!==expectedLocalVersion||row.baseRevision>=revision)))
      throw Error('本机档案发生变更，不能覆盖远端恢复结果');
     const next={recordId:id,kind,data,dirty:false,baseRevision:revision,sha256,
      localVersion:(row?.localVersion||0)+1};
     store.put(next);set(next.localVersion);
    });
   });
  }
  async function markSynced({recordId,expectedLocalVersion,revision,sha256}){
   const id=validId(recordId);assertDigest(sha256);
   if(!Number.isSafeInteger(expectedLocalVersion)||expectedLocalVersion<1||
    !Number.isSafeInteger(revision)||revision<1)throw Error('同步确认版本无效');
   return tx(['records'],'readwrite',(tr,set,guard)=>{
    const store=tr.objectStore('records'),req=store.get(id);
    req.onsuccess=guard(()=>{
     const row=req.result;
     if(!row||!row.dirty||row.localVersion!==expectedLocalVersion||
      row.baseRevision+1!==revision){set(false);return}
     store.put({...row,dirty:false,baseRevision:revision,sha256});
     set(true);
    });
   });
  }
  function journal(){
   return Object.freeze({
    load(audioId){
     const id=validId(audioId);
     return tx(['voiceCheckpoints'],'readonly',(tr,set,guard)=>{
      const req=tr.objectStore('voiceCheckpoints').get(id);
      req.onsuccess=guard(()=>set(req.result?.checkpoint||null));
     });
    },
    save(audioId,checkpoint){
     const id=validId(audioId);
     if(checkpoint?.audioId!==id||checkpoint?.owner!==account||!Array.isArray(checkpoint.chunks)||
      checkpoint.chunks.length>16||checkpoint.chunks.length<1||!checkpoint.originalSha256)
      throw Error('原声断点缓存不属于当前账号');
     if(new TextEncoder().encode(JSON.stringify(checkpoint)).length>MAX_CHECKPOINT_BYTES)
      throw Error('原声断点缓存超过本机容量');
     assertDigest(checkpoint.originalSha256);
     return tx(['voiceCheckpoints'],'readwrite',(tr,set,guard)=>{
      const store=tr.objectStore('voiceCheckpoints'),req=store.get(id);
      req.onsuccess=guard(()=>{
       if(req.result)throw Error('断点缓存已经存在，禁止替换加密分片');
       store.add({audioId:id,owner:account,checkpoint,uploaded:false});
       set(true);
      });
     });
    },
    markUploaded(audioId,{originalSha256,manifest}){
     const id=validId(audioId);assertDigest(originalSha256);
     return tx(['voiceCheckpoints'],'readwrite',(tr,set,guard)=>{
      const store=tr.objectStore('voiceCheckpoints'),req=store.get(id);
      req.onsuccess=guard(()=>{
       const row=req.result;
       if(!row||row.owner!==account||row.checkpoint.originalSha256!==originalSha256||
        manifest?.audioId!==id||manifest.owner!==account){set(false);return}
       store.put({...row,uploaded:true,verifiedManifest:manifest});
       set(true);
      });
     });
    }
   });
  }
  async function saveIfAbsent(audioId,{bytes,mimeType,originalSha256}){
   const id=validId(audioId),content=assertBytes(bytes);
   assertMime(mimeType);assertDigest(originalSha256);
   return tx(['audioMasters'],'readwrite',(tr,set,guard)=>{
    const store=tr.objectStore('audioMasters'),req=store.get(id);
    req.onsuccess=guard(()=>{
     if(req.result){set(false);return}
     store.add({audioId:id,owner:account,bytes:content,mimeType,originalSha256});
     set(true);
    });
   });
  }
  async function readOriginal(audioId){
   const id=validId(audioId);
   return tx(['audioMasters'],'readonly',(tr,set,guard)=>{
    const req=tr.objectStore('audioMasters').get(id);
    req.onsuccess=guard(()=>{
     const value=req.result;
     if(value&&value.owner!==account)throw Error('原声音频所有者不匹配');
     set(value?{bytes:value.bytes,mimeType:value.mimeType,originalSha256:value.originalSha256}:null);
    });
   });
  }
  function close(){
   closed=true;
   const p=dbPromise;
   if(p)p.then(db=>db.close(),()=>{});
  }
  return Object.freeze({owner:account,databaseName:name,listMetadata,read,edit,stageLegacyImport,stageRemote,markSynced,
   audioJournal:journal(),saveIfAbsent,readOriginal,close});
 }
 return Object.freeze({makeAdapter});
});
