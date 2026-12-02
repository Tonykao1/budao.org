/* BUDAO My Grass Cloud: explicit, one-cycle encrypted text sync coordinator.
 * The app supplies an owner-scoped, atomic IndexedDB adapter. It is NEVER auto-started.
 * Does not transfer audio until an approved private object store is operational.
 */
(function(root,factory){
 'use strict';
 const api=factory(root?.BudaoGrassCloud||(typeof require==='function'?require('./my-grass-cloud-v1.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassCloudSync=api;
})(typeof globalThis==='object'?globalThis:null,function(Cloud){
 'use strict';
 if(!Cloud)throw Error('缺少原声加密模块');
 const MAX_PAGES=8;
 function assertAdapter(local){
  for(const method of ['listMetadata','read','stageRemote','markSynced']){
   if(typeof local?.[method]!=='function')throw Error('本地档案适配器缺少必要的原子操作：'+method);
  }
 }
 function assertTransport(transport){
  for(const method of ['status','list','get','commit']){
   if(typeof transport?.[method]!=='function')throw Error('同步传输接口不完整');
  }
 }
 function assertFresh(before,after){
  if(!after||!before||after.recordId!==before.recordId||
     after.localVersion!==before.localVersion||
     Boolean(after.dirty)!==Boolean(before.dirty)||
     Number(after.baseRevision||0)!==Number(before.baseRevision||0))
   throw Error('本机古卷在同步期间发生变化，不能覆盖');
 }
 async function allRemote(transport){
  const records=[],seen=new Set();
  let cursor=null;
  for(let page=0;page<MAX_PAGES;page++){
   const result=await transport.list(cursor);
   if(!Array.isArray(result?.records))throw Error('云端记录清单不可用');
   for(const row of result.records){
    if(seen.has(row.recordId))throw Error('云端记录清单重复');
    seen.add(row.recordId);records.push(row);
   }
   if(!result.nextCursor)return records;
   if(result.nextCursor===cursor)throw Error('云端分页游标未前进');
   cursor=result.nextCursor;
  }
  throw Error('云端记录数量超出单次同步限制');
 }
 async function syncOnce({owner,key,local,transport}){
  assertAdapter(local);assertTransport(transport);
  if(!key||key.algorithm?.name!=='AES-GCM'||key.extractable)throw Error('需要已解锁的设备端加密密钥');
  const status=await transport.status();
  if(!status?.vault)throw Error('同步空间尚未初始化');
  await Cloud.verifyVaultKey({owner,key,descriptor:status.vault});
  const localRecords=await local.listMetadata();
  const remoteRecords=await allRemote(transport);
  const plan=Cloud.planSync(localRecords,remoteRecords);
  const localMap=new Map(localRecords.map(row=>[row.recordId,row]));
  const remoteMap=new Map(remoteRecords.map(row=>[row.recordId,row]));
  const result={uploaded:[],downloaded:[],conflicts:[...plan.conflicts],
   remoteDeletions:[...plan.remoteDeletions],localOnly:[...plan.localOnly],
   textRecordsComplete:false,originalVoiceSynced:false};
  // Pull only after AES-GCM authentication, and only if local row is still unchanged.
  // The adapter must commit plaintext and its new revision in one local transaction.
  for(const id of plan.pull){
   const meta=remoteMap.get(id),row=await transport.get(id);
   if(!row||row.deleted||row.revision!==meta.revision||row.sha256!==meta.sha256){
    result.conflicts.push(id);continue;
   }
   const data=await Cloud.openRecord({key,owner,record:row});
   const fresh=await local.listMetadata();
   const original=localMap.get(id),current=fresh.find(x=>x.recordId===id);
   if(original){
    try{assertFresh(original,current)}catch(_){result.conflicts.push(id);continue}
   }else if(current){result.conflicts.push(id);continue}
   await local.stageRemote({recordId:id,kind:row.kind,data,revision:row.revision,
    sha256:row.sha256,expectedLocalVersion:original?.localVersion??null});
   result.downloaded.push(id);
  }
  for(const pending of plan.push){
   const id=pending.recordId,original=localMap.get(id),row=await local.read(id);
   try{assertFresh(original,row)}catch(_){result.conflicts.push(id);continue}
   if(!row.dirty||row.deleted){result.conflicts.push(id);continue}
   const encrypted=await Cloud.sealRecord({key,owner,id,kind:row.kind,data:row.data});
   let stored;
   try{stored=await transport.commit({...encrypted,expectedRevision:pending.expectedRevision})}
   catch(err){
    if(err?.status===409){result.conflicts.push(id);continue}
    throw err; // No local clean marker on transport failure; safe to retry.
   }
   if(!Number.isSafeInteger(stored?.revision)||stored.revision!==pending.expectedRevision+1)
    throw Error('云端确认的版本号不可信；保持本机待同步');
   // markSynced MUST compare expectedLocalVersion in a local transaction.
   const marked=await local.markSynced({recordId:id,expectedLocalVersion:row.localVersion,
    revision:stored.revision,sha256:encrypted.sha256});
   if(marked!==true){result.conflicts.push(id);continue}
   result.uploaded.push(id);
  }
  result.textRecordsComplete=!result.conflicts.length&&!result.remoteDeletions.length&&
   !result.localOnly.length;
  // Audio is not yet an approved cloud service, so never claim a complete sync.
  return result;
 }
 function httpTransport({endpoint='/api/my-grass-cloud',fetchImpl}={}){
  const send=fetchImpl||(typeof fetch==='function'?fetch:null);
  if(typeof send!=='function')throw Error('当前设备没有同步传输能力');
  // No cross-origin upload, no bearer tokens in client code.
  if(typeof endpoint!=='string'||!/^\/api\/my-grass-cloud$/.test(endpoint))
   throw Error('同步端点必须使用受保护的同源 API');
  async function call(method,params,body){
   const url=endpoint+(params?'?'+new URLSearchParams(params):'');
   const res=await send(url,{method,credentials:'same-origin',cache:'no-store',
    headers:method==='POST'?{'Content-Type':'application/json'}:{},
    ...(method==='POST'?{body:JSON.stringify(body)}:{})});
   let payload;try{payload=await res.json()}catch(_){throw Error('云端响应无效')}
   if(!res.ok||!payload.ok){
    const err=new Error('云端同步未完成：'+String(payload.reason||res.status));
    err.status=res.status;throw err;
   }
   return payload;
  }
  return Object.freeze({
   status:()=>call('GET',{action:'status'}),
   list:after=>call('GET',{action:'list',...(after?{after}:{})}),
   get:recordId=>call('GET',{action:'get',recordId}).then(v=>v.record),
   commit:record=>call('POST',null,{action:'commit',...record})
  });
 }
 return Object.freeze({syncOnce,httpTransport});
});
