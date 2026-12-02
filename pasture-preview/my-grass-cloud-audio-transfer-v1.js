/* MY GRASS CLOUD — resumable encrypted original-voice transfer coordinator.
 * Provider-neutral. Requires explicitly supplied private remote + durable IndexedDB
 * journal adapters. No network calls unless upload/download is called by the app.
 */
(function(root,factory){
 'use strict';
 const api=factory(root?.BudaoGrassCloud||(typeof require==='function'?require('./my-grass-cloud-v1.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassCloudAudio=api;
})(typeof globalThis==='object'?globalThis:null,function(Cloud){
 'use strict';
 if(!Cloud)throw Error('缺少音频加密引擎');
 const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const MAX_AUDIO=20*1024*1024,MAX_CHUNKS=16;
 function ensure(value,condition){if(!condition)throw Error(value)}
 function checkIds(owner,audioId){
  ensure('无效的账号或原声编号',UUID.test(owner||'')&&UUID.test(audioId||''));
  return {owner:owner.toLowerCase(),audioId:audioId.toLowerCase()};
 }
 function digest(bytes){
  const cryptoObject=(typeof globalThis==='object'&&globalThis.crypto?.subtle)?globalThis.crypto:
   (typeof require==='function'?require('node:crypto').webcrypto:null);
  if(!cryptoObject?.subtle)throw Error('设备不支持SHA-256校验');
  return cryptoObject.subtle.digest('SHA-256',bytes).then(hash=>
   Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''));
 }
 function mime(value){
  ensure('原声MIME无效',typeof value==='string'&&value.length<=100&&
   /^audio\/[a-z0-9.+_-]+(?:;[a-z0-9=;+._-]+)?$/i.test(value));
  return value;
 }
 function localJournal(journal){
  for(const method of ['load','save','markUploaded']){
   ensure('缺少耐久化的原声断点记录：'+method,typeof journal?.[method]==='function');
  }
 }
 function uploaderRemote(remote){
  for(const method of ['hasChunk','putChunk','commitManifest']){
   ensure('缺少经过授权的私有对象存储接口：'+method,typeof remote?.[method]==='function');
  }
 }
 async function bytesOf(blob){
  const bytes=blob instanceof Uint8Array?blob:blob instanceof ArrayBuffer?new Uint8Array(blob):
   (blob&&typeof blob.arrayBuffer==='function')?new Uint8Array(await blob.arrayBuffer()):null;
  ensure('无法读取本机原声音频',bytes&&bytes.length>0&&bytes.length<=MAX_AUDIO);
  return bytes;
 }
 async function upload({owner,audioId,key,blob,mimeType,remote,journal}){
  const ids=checkIds(owner,audioId);localJournal(journal);uploaderRemote(remote);
  const bytes=await bytesOf(blob),originalSha256=await digest(bytes),type=mime(mimeType||blob?.type);
  const count=Math.ceil(bytes.length/Cloud.AUDIO_CHUNK_BYTES);
  ensure('录音分片数量超出上限',count>=1&&count<=MAX_CHUNKS);
  let checkpoint=await journal.load(ids.audioId);
  if(checkpoint){
   ensure('原声已存在不匹配的上传记录，禁止覆盖',checkpoint.owner===ids.owner&&checkpoint.audioId===ids.audioId&&
    checkpoint.size===bytes.length&&checkpoint.mimeType===type&&checkpoint.originalSha256===originalSha256&&
    Array.isArray(checkpoint.chunks)&&checkpoint.chunks.length===count);
  }else{
   const chunks=[];
   for(let i=0;i<count;i++){
    const part=bytes.subarray(i*Cloud.AUDIO_CHUNK_BYTES,(i+1)*Cloud.AUDIO_CHUNK_BYTES);
    chunks.push(await Cloud.sealAudioChunk({key,owner:ids.owner,audioId:ids.audioId,index:i,bytes:part}));
   }
   checkpoint={version:1,...ids,size:bytes.length,mimeType:type,originalSha256,chunks};
   await journal.save(ids.audioId,checkpoint); // Persist encrypted parts before upload.
  }
  for(let index=0;index<count;index++){
   const chunk=checkpoint.chunks[index];
   ensure('上传缓存分片编号无效',chunk?.audioId===ids.audioId&&
    chunk.index===index&&chunk.size>0&&chunk.size<=Cloud.AUDIO_CHUNK_BYTES);
   const clear=await Cloud.openAudioChunk({key,owner:ids.owner,chunk});
   const originalPart=bytes.subarray(index*Cloud.AUDIO_CHUNK_BYTES,(index+1)*Cloud.AUDIO_CHUNK_BYTES);
   ensure('上传断点缓存与本机原声内容不一致',clear.length===originalPart.length&&
    await digest(clear)===await digest(originalPart));
   // Server must authenticate account, object key, digest and owner-bound lease.
   if(!await remote.hasChunk(ids.audioId,chunk.index,chunk.sha256))
    await remote.putChunk(ids.audioId,chunk.index,chunk);
  }
  const manifest={version:1,...ids,size:checkpoint.size,mimeType:type,originalSha256,
   chunks:checkpoint.chunks.map(({index,size,nonce,sha256})=>({index,size,nonce,sha256}))};
  const ack=await remote.commitManifest(manifest);
  ensure('云端尚未确认所有加密分片',ack?.verified===true&&ack?.originalSha256===originalSha256&&ack?.chunks===count);
  // If local acknowledgement fails, leave journal so a retry is idempotent.
  const marked=await journal.markUploaded(ids.audioId,{originalSha256,manifest});
  ensure('本机原声同步状态未能可靠保存',marked===true);
  return {verified:true,parts:count,originalSha256,size:bytes.length};
 }
 function assertManifest(manifest,ids){
  ensure('云端音频清单不属于当前账号',manifest?.version===1&&manifest.owner===ids.owner&&manifest.audioId===ids.audioId);
  ensure('云端音频清单长度无效',Number.isSafeInteger(manifest.size)&&manifest.size>0&&manifest.size<=MAX_AUDIO);
  mime(manifest.mimeType);
  ensure('云端音频摘要无效',/^[a-f0-9]{64}$/.test(manifest.originalSha256||''));
  ensure('云端音频分片清单无效',Array.isArray(manifest.chunks)&&manifest.chunks.length>=1&&manifest.chunks.length<=MAX_CHUNKS);
  let total=0;
  manifest.chunks.forEach((part,i)=>{
   ensure('云端音频分片顺序或长度无效',part.index===i&&Number.isSafeInteger(part.size)&&
    part.size>0&&part.size<=Cloud.AUDIO_CHUNK_BYTES&&
    /^[a-f0-9]{64}$/.test(part.sha256||'')&&typeof part.nonce==='string');
   total+=part.size;
  });
  ensure('云端音频分片大小之和不匹配',total===manifest.size);
 }
 async function download({owner,audioId,key,remote,local}){
  const ids=checkIds(owner,audioId);
  ensure('恢复接口不完整',typeof remote?.getManifest==='function'&&typeof remote.downloadChunk==='function'&&
   typeof local?.saveIfAbsent==='function');
  const manifest=await remote.getManifest(ids.audioId);
  assertManifest(manifest,ids);
  const buffers=[];
  for(const part of manifest.chunks){
   const encrypted=await remote.downloadChunk(ids.audioId,part.index);
   ensure('云端原声加密分片与清单不一致',encrypted?.audioId===ids.audioId&&encrypted?.index===part.index&&
    encrypted?.sha256===part.sha256&&encrypted?.nonce===part.nonce&&encrypted?.size===part.size);
   buffers.push(await Cloud.openAudioChunk({owner:ids.owner,key,chunk:encrypted}));
  }
  const combined=new Uint8Array(manifest.size);let offset=0;
  for(const chunk of buffers){combined.set(chunk,offset);offset+=chunk.length}
  ensure('云端原声恢复摘要验证失败',await digest(combined)===manifest.originalSha256);
  // saveIfAbsent must verify a matching authenticated resident and avoid replacing originals.
  const saved=await local.saveIfAbsent(ids.audioId,{bytes:combined,mimeType:manifest.mimeType,originalSha256:manifest.originalSha256});
  ensure('本机已有原声或恢复写入失败，未覆盖',saved===true);
  return {verified:true,size:combined.length,originalSha256:manifest.originalSha256};
 }
 return Object.freeze({upload,download,MAX_AUDIO,MAX_CHUNKS});
});
