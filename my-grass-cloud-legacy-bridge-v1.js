/* MY GRASS CLOUD — deterministic migration bridge for legacy My Grass v2 archives.
 * Converts private local notebook identifiers into stable cloud UUIDs.
 * Pure client-side mapping. Does not read files, upload, sync or modify originals.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassCloudLegacyBridge=api;
})(typeof globalThis==='object'?globalThis:null,function(){
 'use strict';
 const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const te=new TextEncoder(),MAX_RECORD_BYTES=24*1024,MAX_RECORDS=256;
 const FORMAT='budao-my-grass',VERSION=2;
 function uuid(value){if(typeof value!=='string'||!UUID.test(value))throw Error('牧场居民身份格式无效');return value.toLowerCase()}
 function ownerFromScope(scope){
  if(typeof scope!=='string'||!/^pasture-resident-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(scope))
   throw Error('必须使用已核实的本人牧场居民身份');
  return uuid(scope.slice('pasture-resident-'.length));
 }
 function safeLabel(value,max=512){
  if(typeof value!=='string'||!value.length||value.length>max||/[\u0000-\u001f\u007f]/.test(value))
   throw Error('旧古卷的记录编号不符合要求');
  return value;
 }
 function cryptoProvider(){
  if(typeof globalThis==='object'&&globalThis.crypto?.subtle)return globalThis.crypto;
  if(typeof require==='function')return require('node:crypto').webcrypto;
  throw Error('浏览器不支持安全的古卷编号映射');
 }
 async function stableId({owner,type,legacyId}){
  const id=uuid(owner),category=safeLabel(type,32),old=safeLabel(legacyId);
  if(!['entry','draft','micro','graph','index','audio'].includes(category))throw Error('编号类型不可用');
  const bytes=te.encode('BUDAO:MY-GRASS:CLOUD:ID:v1\n'+id+'\n'+category+'\n'+old);
  const hash=new Uint8Array(await cryptoProvider().subtle.digest('SHA-256',bytes));
  // Version 8 (custom deterministic) UUID, RFC 9562 variant. Domain-separated.
  hash[6]=(hash[6]&15)|0x80;hash[8]=(hash[8]&63)|0x80;
  const hex=[...hash.subarray(0,16)].map(v=>v.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join('-');
 }
 function hasAudio(item){return item?.reading?.audioId||null}
 function validateArchive({scope,archive}){
  const owner=ownerFromScope(scope);
  if(!archive||archive.format!==FORMAT||archive.version!==VERSION||archive.identityScope!==scope)
   throw Error('古卷不属于当前登录居民，拒绝导入');
  if(!Array.isArray(archive.entries)||!Array.isArray(archive.micros)||
   !archive.currentDraft||typeof archive.currentDraft!=='object'||
   !archive.lightGraph||!Array.isArray(archive.lightGraph.relations)||!Array.isArray(archive.lightGraph.events)||
   (archive.lightGraph.bridges!==undefined&&!Array.isArray(archive.lightGraph.bridges)))
   throw Error('古卷内容结构不完整，拒绝迁移');
  const ids=new Set(),micros=new Set(),voiceIds=new Set();
  for(const entry of archive.entries){
   const id=safeLabel(entry?.id,256);
   if(ids.has(id))throw Error('古卷里有重复的历史记录编号');
   ids.add(id);
   if(hasAudio(entry))voiceIds.add(safeLabel(entry.reading.audioId));
  }
  safeLabel(archive.currentDraft.id,256);
  if(hasAudio(archive.currentDraft))voiceIds.add(safeLabel(archive.currentDraft.reading.audioId));
  for(const micro of archive.micros){
   const id=safeLabel(micro?.id,256);
   if(micros.has(id))throw Error('古卷里有重复的微分享编号');
   micros.add(id);
  }
  const declared=archive.audioManifest?.requiredAudioIds;
  if(!Array.isArray(declared)||declared.length!==voiceIds.size||
   new Set(declared).size!==voiceIds.size||declared.some(v=>!voiceIds.has(v)))
   throw Error('古卷声明的原声清单与实际录音不匹配');
  for(const voiceId of voiceIds){
   if(!voiceId.startsWith(scope+':')||voiceId.length>512)
    throw Error('发现不属于本人的原声编号，拒绝迁移');
  }
  if(archive.entries.length+archive.micros.length+3+voiceIds.size>MAX_RECORDS)
   throw Error('现有古卷条目与原声超出当前云端容量上限，不能部分迁移');
  return {owner,voiceIds};
 }
 function safeScripture(item){
  if(!item||typeof item!=='object')return item;
  const scripture=item.scripture;
  if(!scripture||typeof scripture!=='object')return {...item};
  const isEsV=String(scripture.source||'').toLowerCase()==='esv'||
   /^english standard version(?:\s*\(esv\))?$/i.test(String(scripture.translation||''));
  return {...item,scripture:isEsV?{...scripture,text:'',storage:'reference-only'}:{...scripture}};
 }
 function validateRecord(row){
  const text=JSON.stringify({format:'budao-cloud-record',version:1,kind:row.kind,data:row.data});
  if(te.encode(text).length>MAX_RECORD_BYTES)throw Error('古卷存在超过24KB的单条记录，不能安全同步');
  return row;
 }
 async function buildPlan({scope,archive}){
  const {owner,voiceIds}=validateArchive({scope,archive}),records=[];
  const entryIds=[],microIds=[],voiceRefs=[];
  for(const entry of archive.entries){
   const recordId=await stableId({owner,type:'entry',legacyId:entry.id});
   entryIds.push(recordId);
   records.push(validateRecord({recordId,kind:'folio',data:{category:'legacy-entry',legacyId:entry.id,entry:safeScripture(entry)}}));
  }
  for(const item of archive.micros){
   const recordId=await stableId({owner,type:'micro',legacyId:item.id});
   microIds.push(recordId);
   records.push(validateRecord({recordId,kind:'insight',data:{category:'legacy-micro',legacyId:item.id,micro:item}}));
  }
  const graphId=await stableId({owner,type:'graph',legacyId:'only'});
  records.push(validateRecord({recordId:graphId,kind:'insight',data:{category:'legacy-light-graph',graph:archive.lightGraph}}));
  const draftId=await stableId({owner,type:'draft',legacyId:'current'});
  records.push(validateRecord({recordId:draftId,kind:'folio',data:{category:'legacy-current-draft',draft:safeScripture(archive.currentDraft)}}));
  for(const legacyId of voiceIds){
   voiceRefs.push({legacyAudioId:legacyId,cloudAudioId:await stableId({owner,type:'audio',legacyId})});
  }
  const indexId=await stableId({owner,type:'index',legacyId:'only'});
  records.push(validateRecord({recordId:indexId,kind:'folio',data:{
   category:'legacy-index',version:1,owner,entryIds,microIds,graphId,draftId,voiceRefs,
   exportedAt:archive.exportedAt||null
  }}));
  const ids=new Set(records.map(r=>r.recordId));
  if(ids.size!==records.length||voiceRefs.some(v=>ids.has(v.cloudAudioId)))
   throw Error('古卷的云端编号发生冲突，拒绝迁移');
  return {owner,scope,records,voiceRefs,indexId,metadata:{entries:entryIds.length,micros:microIds.length,
   voiceMasters:voiceRefs.length,encryptedRecords:records.length}};
 }
 async function restoreArchive({scope,records}){
  const owner=ownerFromScope(scope);
  if(!Array.isArray(records)||records.length<3||records.length>MAX_RECORDS)
   throw Error('待恢复的云端记录不完整');
  const indexId=await stableId({owner,type:'index',legacyId:'only'});
  const byId=new Map(records.map(r=>[r.recordId,r]));
  if(byId.size!==records.length)throw Error('云端古卷含重复记录');
  const idx=byId.get(indexId);
  if(!idx||idx.kind!=='folio'||idx.data?.category!=='legacy-index'||idx.data.owner!==owner)
   throw Error('缺少已验证的古卷目录');
  const index=idx.data;
  if(!Array.isArray(index.entryIds)||!Array.isArray(index.microIds)||
   !Array.isArray(index.voiceRefs)||!index.graphId||!index.draftId||
   index.entryIds.length+index.microIds.length+3!==records.length)
   throw Error('云端古卷记录数量不完整');
  const expect=new Set([...index.entryIds,...index.microIds,index.graphId,index.draftId,indexId]);
  if(expect.size!==records.length||records.some(r=>!expect.has(r.recordId)))
   throw Error('云端古卷目录与记录不一致');
  async function row(id,kind,category,key,legacyType){
   const record=byId.get(id);
   if(!record||record.kind!==kind||record.data?.category!==category||!record.data[key])
    throw Error('云端古卷缺少必要的完整记录');
   if(legacyType){
    const legacyId=safeLabel(record.data[key].id,256);
    if(record.data.legacyId!==legacyId||
     id!==await stableId({owner,type:legacyType,legacyId}))
     throw Error('云端古卷编号与原始内容不一致');
   }
   return record.data[key];
  }
  if(index.graphId!==await stableId({owner,type:'graph',legacyId:'only'})||
   index.draftId!==await stableId({owner,type:'draft',legacyId:'current'}))
   throw Error('云端古卷固定目录编号无效');
  const entries=[];
  for(const id of index.entryIds)entries.push(await row(id,'folio','legacy-entry','entry','entry'));
  const micros=[];
  for(const id of index.microIds)micros.push(await row(id,'insight','legacy-micro','micro','micro'));
  const currentDraft=await row(index.draftId,'folio','legacy-current-draft','draft');
  const lightGraph=await row(index.graphId,'insight','legacy-light-graph','graph');
  const archive={format:FORMAT,version:VERSION,identityScope:scope,currentDraft,entries,micros,
   lightGraph,audioManifest:{included:false,requiredAudioIds:index.voiceRefs.map(v=>v.legacyAudioId)},
   exportedAt:index.exportedAt||null};
  const check=validateArchive({scope,archive});
  const voiceIds=new Set(index.voiceRefs.map(v=>v.legacyAudioId));
  const cloudIds=new Set(index.voiceRefs.map(v=>v.cloudAudioId));
  if(voiceIds.size!==check.voiceIds.size||cloudIds.size!==check.voiceIds.size)
   throw Error('原声音频对应关系不完整');
  for(const voice of index.voiceRefs){
   if(!check.voiceIds.has(voice.legacyAudioId)||
    voice.cloudAudioId!==await stableId({owner,type:'audio',legacyId:voice.legacyAudioId}))
    throw Error('原声音频身份映射与古卷不一致');
  }
  return archive;
 }
 return Object.freeze({ownerFromScope,stableId,validateArchive,buildPlan,restoreArchive});
});
