/* MY GRASS CLOUD — verified cloud-to-legacy-original recovery plan.
 * Read-only until a separate, explicit IndexedDB transaction commits originals.
 * Never auto-runs. Does not publish, train, transcode, or overwrite voice.
 */
(function(root,factory){
 'use strict';
 const api=factory(
  root?.BudaoGrassCloud||(typeof require==='function'?require('./my-grass-cloud-v1.js'):null),
  root?.BudaoGrassCloudLegacyBridge||(typeof require==='function'?require('./my-grass-cloud-legacy-bridge-v1.js'):null),
  root?.BudaoGrassCloudAudio||(typeof require==='function'?require('./my-grass-cloud-audio-transfer-v1.js'):null)
 );
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassCloudLegacyRestore=api;
})(typeof globalThis==='object'?globalThis:null,function(Cloud,Bridge,Audio){
 'use strict';
 if(!Cloud||!Bridge||!Audio)throw Error('原声云端恢复依赖不完整');
 const MAX_TOTAL=64*1024*1024,MAX_VOICES=256;
 function must(test,message){if(!test)throw Error(message)}
 function ensureIdentity(owner,ownerIsCurrent){
  must(typeof ownerIsCurrent==='function'&&ownerIsCurrent()===owner,'牧场居民身份已经改变，停止云端恢复');
 }
 function verifyJourney(item,normalize){
  const reading=item?.reading,journey=item?.readingJourney;
  if(!journey)return; // Old recordings without a verse timeline remain unbound; never fabricate one.
  must(typeof normalize==='function','缺少原声逐节时间轴验证器');
  const checked=normalize(journey);
  must(checked?.status==='completed'&&reading?.audioId&&
   checked.audio?.audioId===reading.audioId,'原声与经文轨迹未能绑定');
  must(Number.isFinite(Number(reading.size))&&Number(reading.size)>0&&
   Number(reading.size)===Number(checked.audio.size),'原声大小与读经轨迹不一致');
  must(checked.segments?.length>0&&checked.segments[0].startMs===0&&
   Number.isFinite(checked.durationMs)&&checked.durationMs>0&&
   checked.segments.at(-1).endMs===checked.durationMs,'逐节读经轨迹不完整');
  if(reading.mimeType&&checked.audio.mimeType)
   must(reading.mimeType===checked.audio.mimeType,'原声媒体格式与逐节时间轴不一致');
  if(item.scripture?.reference&&checked.reference)
   must(item.scripture.reference===checked.reference,'原声轨迹对应的经文与档案不一致');
 }
 async function fetchRecords({owner,key,transport,scope,ownerIsCurrent}){
  ensureIdentity(owner,ownerIsCurrent);
  const status=await transport.status();
  ensureIdentity(owner,ownerIsCurrent);
  must(status?.vault,'私人云端古卷尚未启用');
  await Cloud.verifyVaultKey({owner,key,descriptor:status.vault});
  const indexId=await Bridge.stableId({owner,type:'index',legacyId:'only'});
  async function fetchOne(recordId,kind){
   ensureIdentity(owner,ownerIsCurrent);
   const record=await transport.get(recordId);
   ensureIdentity(owner,ownerIsCurrent);
   must(record?.recordId===recordId&&!record.deleted&&record.kind===kind&&
    Number.isSafeInteger(record.revision)&&record.revision>=1,
    '云端古卷记录缺失、被删除或类型不匹配');
   return {recordId,kind,data:await Cloud.openRecord({owner,key,record})};
  }
  const index=await fetchOne(indexId,'folio');
  must(index.data?.category==='legacy-index'&&index.data?.owner===owner&&
   Array.isArray(index.data.entryIds)&&Array.isArray(index.data.microIds)&&
   Array.isArray(index.data.voiceRefs)&&
   index.data.entryIds.length+index.data.microIds.length+3<=256,'云端古卷目录不完整');
  const ids=[
   ...index.data.entryIds.map(recordId=>({recordId,kind:'folio'})),
   ...index.data.microIds.map(recordId=>({recordId,kind:'insight'})),
   {recordId:index.data.draftId,kind:'folio'},
   {recordId:index.data.graphId,kind:'insight'}
  ];
  const unique=new Set([indexId]);
  for(const row of ids){
   must(typeof row.recordId==='string'&&!unique.has(row.recordId),'云端古卷目录包含重复编号');
   unique.add(row.recordId);
  }
  const records=[index];
  for(const row of ids)records.push(await fetchOne(row.recordId,row.kind));
  ensureIdentity(owner,ownerIsCurrent);
  const archive=await Bridge.restoreArchive({scope,records});
  must(archive.audioManifest?.requiredAudioIds.length===index.data.voiceRefs.length,
   '云端古卷原声数量不匹配');
  return {archive,voiceRefs:index.data.voiceRefs};
 }
 async function prepare({scope,key,transport,remote,ownerIsCurrent,normalizeJourney}){
  const owner=Bridge.ownerFromScope(scope);
  must(typeof transport?.get==='function'&&typeof transport?.status==='function',
   '缺少受保护的古卷云端接口');
  must(typeof remote?.getManifest==='function'&&typeof remote?.downloadChunk==='function',
   '缺少受保护的原声云端接口');
  ensureIdentity(owner,ownerIsCurrent);
  const {archive,voiceRefs}=await fetchRecords({owner,key,transport,scope,ownerIsCurrent});
  for(const item of [...archive.entries,archive.currentDraft])verifyJourney(item,normalizeJourney);
  must(voiceRefs.length<=MAX_VOICES,'云端古卷原声数量超出限制');
  const recordings=[];let total=0;
  for(const voice of voiceRefs){
   ensureIdentity(owner,ownerIsCurrent);
   let recovered=null;
   const temporary={saveIfAbsent:async(_,value)=>{
    must(!recovered,'原声恢复发生重复写入');
    recovered=value;return true;
   }};
   await Audio.download({owner,audioId:voice.cloudAudioId,key,remote,local:temporary});
   ensureIdentity(owner,ownerIsCurrent);
   must(recovered?.bytes instanceof Uint8Array&&recovered.bytes.length>0,
    '原声音频没有完整恢复');
   total+=recovered.bytes.length;
   must(total<=MAX_TOTAL,'私人原声总量超出本机恢复限制');
   const matches=[...archive.entries,archive.currentDraft].filter(x=>x?.reading?.audioId===voice.legacyAudioId);
   must(matches.length>0,'原声不在古卷清单中');
   for(const item of matches){
    const expectedSize=Number(item.reading.size);
    if(Number.isFinite(expectedSize)&&expectedSize>0)
     must(expectedSize===recovered.bytes.length,'原声字节数与旧古卷不一致');
    if(item.reading.mimeType)
     must(item.reading.mimeType===recovered.mimeType,'原声编码与旧古卷不一致');
   }
   recordings.push({id:voice.legacyAudioId,mimeType:recovered.mimeType,
    bytes:recovered.bytes,sha256:recovered.originalSha256,cloudId:voice.cloudAudioId});
  }
  ensureIdentity(owner,ownerIsCurrent);
  must(recordings.length===archive.audioManifest.requiredAudioIds.length &&
   new Set(recordings.map(x=>x.id)).size===recordings.length,'云端原声缺失或重复');
  return {scope,owner,archive,recordings,verifiedText:archive.entries.length,
   verifiedVoiceMasters:recordings.length,verifiedVoiceBytes:total,
   // Explicitly a prepared in-memory result, NEVER "已同步" or automatically stored.
   stage:'verified-in-memory'};
 }
 return Object.freeze({prepare,verifyJourney});
});
