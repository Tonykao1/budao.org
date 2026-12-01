/* BUDAO My Grass Cloud v1 — local-first, zero-knowledge protocol primitives.
 * No network, persistence, device tracking, analytics, or automatic data upload.
 * All original-voice bytes are encrypted BEFORE any future object-store transfer.
 */
(function(root,factory){
 'use strict';
 const moduleApi=factory();
 if(typeof module==='object'&&module.exports)module.exports=moduleApi;
 if(root)root.BudaoGrassCloud=moduleApi;
})(typeof globalThis==='object'?globalThis:null,function(){
 'use strict';
 const SCHEMA=1,ITERATIONS=310000,MAX_RECORD_BYTES=24*1024,AUDIO_CHUNK_BYTES=2*1024*1024;
 const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const te=new TextEncoder(),td=new TextDecoder('utf-8',{fatal:true});
 const kinds=Object.freeze(['folio','insight','manifest']);
 function provider(){
  if(typeof globalThis==='object'&&globalThis.crypto?.subtle&&globalThis.crypto.getRandomValues)return globalThis.crypto;
  if(typeof require==='function')return require('node:crypto').webcrypto;
  throw Error('当前设备不支持安全加密');
 }
 function bytesToBase64(bytes){
  if(typeof Buffer!=='undefined')return Buffer.from(bytes).toString('base64');
  let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
 }
 function base64ToBytes(s,limit){
  if(typeof s!=='string'||s.length>Math.ceil(limit/3)*4+4||s.length%4!==0||
   !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s))throw Error('无效的加密数据编码');
  const arr=typeof Buffer!=='undefined'?new Uint8Array(Buffer.from(s,'base64')):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  if(arr.length>limit||bytesToBase64(arr)!==s)throw Error('加密数据编码不规范');
  return arr;
 }
 function uuid(value){return typeof value==='string'&&UUID.test(value)}
 function ownerId(value){if(!uuid(value))throw Error('牧场居民身份无效');return value.toLowerCase()}
 function recordId(value){if(!uuid(value))throw Error('记录编号无效');return value.toLowerCase()}
 function secret(value){
  if(typeof value!=='string'||value.length<12||value.length>1024)throw Error('同步恢复口令需12至1024个字符');
  return value;
 }
 function random(n){const c=provider(),data=new Uint8Array(n);c.getRandomValues(data);return data}
 async function digest(bytes){
  const result=new Uint8Array(await provider().subtle.digest('SHA-256',bytes));
  return Array.from(result,b=>b.toString(16).padStart(2,'0')).join('');
 }
 async function vaultKey(passphrase,salt){
  const subtle=provider().subtle;
  const material=await subtle.importKey('raw',te.encode(secret(passphrase)),'PBKDF2',false,['deriveKey']);
  return subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},material,
   {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 function associated(owner,kind,id){return te.encode('budao/my-grass/cloud/v1/'+owner+'/'+kind+'/'+id)}
 function assertKey(key){if(!key||key.type!=='secret'||key.extractable||key.algorithm?.name!=='AES-GCM')throw Error('缺少不可导出的加密密钥');}
 async function encrypt(key,clear,aad){
  assertKey(key);
  const iv=random(12),cipher=new Uint8Array(await provider().subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,clear));
  return {nonce:bytesToBase64(iv),ciphertext:bytesToBase64(cipher),sha256:await digest(cipher)};
 }
 async function decrypt(key,blob,aad,maxBytes){
  assertKey(key);
  const iv=base64ToBytes(blob?.nonce,12),cipher=base64ToBytes(blob?.ciphertext,maxBytes+16);
  if(iv.length!==12||cipher.length<16||blob?.sha256!==await digest(cipher))throw Error('加密内容不完整');
  try{return new Uint8Array(await provider().subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,cipher))}
  catch(_){throw Error('密钥错误、文件损坏或档案身份不一致');}
 }
 async function createVault({owner,passphrase}){
  const id=ownerId(owner),salt=random(16),key=await vaultKey(passphrase,salt);
  const verify=await encrypt(key,te.encode('BUDAO-MY-GRASS-CLOUD-VERIFY-v1'),associated(id,'vault','verify'));
  return {key,descriptor:{version:SCHEMA,salt:bytesToBase64(salt),verifyNonce:verify.nonce,verifyCiphertext:verify.ciphertext,verifySha256:verify.sha256}};
 }
 async function unlockVault({owner,passphrase,descriptor}){
  const id=ownerId(owner);
  if(descriptor?.version!==SCHEMA)throw Error('同步密钥版本不兼容');
  const salt=base64ToBytes(descriptor.salt,16);
  if(salt.length!==16)throw Error('同步密钥盐无效');
  const key=await vaultKey(passphrase,salt);
  const plain=await decrypt(key,{nonce:descriptor.verifyNonce,ciphertext:descriptor.verifyCiphertext,sha256:descriptor.verifySha256},
   associated(id,'vault','verify'),64);
  if(td.decode(plain)!=='BUDAO-MY-GRASS-CLOUD-VERIFY-v1')throw Error('同步口令校验失败');
  return key;
 }
 async function verifyVaultKey({owner,key,descriptor}){
  const id=ownerId(owner);
  if(descriptor?.version!==SCHEMA)throw Error('同步密钥版本不兼容');
  const plain=await decrypt(key,{nonce:descriptor.verifyNonce,ciphertext:descriptor.verifyCiphertext,sha256:descriptor.verifySha256},
   associated(id,'vault','verify'),64);
  if(td.decode(plain)!=='BUDAO-MY-GRASS-CLOUD-VERIFY-v1')throw Error('同步口令校验失败');
  return true;
 }
 async function sealRecord({key,owner,id,kind,data}){
  const user=ownerId(owner),rid=recordId(id);
  if(!kinds.includes(kind))throw Error('记录类型无效');
  const clear=te.encode(JSON.stringify({format:'budao-cloud-record',version:SCHEMA,kind,data}));
  if(clear.length>MAX_RECORD_BYTES)throw Error('这份古卷超过单条同步容量上限');
  const cipher=await encrypt(key,clear,associated(user,kind,rid));
  return {recordId:rid,kind,...cipher};
 }
 async function openRecord({key,owner,record}){
  const user=ownerId(owner),rid=recordId(record?.recordId),kind=record?.kind;
  if(!kinds.includes(kind))throw Error('记录类型无效');
  const clear=await decrypt(key,record,associated(user,kind,rid),MAX_RECORD_BYTES);
  if(clear.length>MAX_RECORD_BYTES)throw Error('古卷明文超出上限');
  const value=JSON.parse(td.decode(clear));
  if(value?.format!=='budao-cloud-record'||value.version!==SCHEMA||value.kind!==kind)throw Error('古卷格式无效');
  return value.data;
 }
 async function sealAudioChunk({key,owner,audioId,index,bytes}){
  const user=ownerId(owner);
  if(!uuid(audioId)||!Number.isSafeInteger(index)||index<0||index>=128)throw Error('原声分片标识无效');
  const clear=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||[]);
  if(!clear.length||clear.length>AUDIO_CHUNK_BYTES)throw Error('原声分片长度无效');
  const cipher=await encrypt(key,clear,associated(user,'audio',audioId.toLowerCase()+':'+index));
  return {audioId:audioId.toLowerCase(),index,size:clear.length,...cipher};
 }
 async function openAudioChunk({key,owner,chunk}){
  const id=chunk?.audioId,index=chunk?.index;
  if(!uuid(id)||!Number.isSafeInteger(index)||index<0||index>=128||
    !Number.isSafeInteger(chunk.size)||chunk.size<1||chunk.size>AUDIO_CHUNK_BYTES)throw Error('原声分片声明无效');
  const clear=await decrypt(key,chunk,associated(ownerId(owner),'audio',id.toLowerCase()+':'+index),AUDIO_CHUNK_BYTES);
  if(clear.length!==chunk.size)throw Error('原声分片大小不一致');
  return clear;
 }
 function planSync(localItems,remoteItems){
  if(!Array.isArray(localItems)||!Array.isArray(remoteItems))throw Error('同步记录列表无效');
  const local=new Map(),remote=new Map();
  for(const row of localItems){const id=recordId(row.recordId);if(local.has(id))throw Error('本机出现重复编号');local.set(id,row)}
  for(const row of remoteItems){const id=recordId(row.recordId);if(remote.has(id))throw Error('云端出现重复编号');
   if(!Number.isSafeInteger(row.revision)||row.revision<1)throw Error('云端版本编号无效');remote.set(id,row)}
  const actions={push:[],pull:[],conflicts:[],remoteDeletions:[],localOnly:[]};
  for(const [id,r] of remote){
   const l=local.get(id);
   if(!l){(r.deleted?actions.remoteDeletions:actions.pull).push(id);continue}
   const base=Number(l.baseRevision)||0;
   if(!Number.isSafeInteger(base)||base<0)throw Error('本机同步基线无效');
   if(l.dirty){
    if(r.deleted||base!==r.revision)actions.conflicts.push(id);
    else actions.push.push({recordId:id,expectedRevision:base});
   }else if(r.revision>base)(r.deleted?actions.remoteDeletions:actions.pull).push(id);
   else if(r.revision<base||(!r.deleted&&l.sha256&&r.sha256&&l.sha256!==r.sha256))actions.conflicts.push(id);
  }
  for(const [id,l] of local){
   if(remote.has(id))continue;
   if(l.dirty&&(!l.baseRevision||l.baseRevision===0))
    actions.push.push({recordId:id,expectedRevision:0});
   else actions.localOnly.push(id); // Never overwrite cloud merely because it is absent in a paginated listing.
  }
  return actions;
 }
 return Object.freeze({ITERATIONS,SCHEMA,MAX_RECORD_BYTES,AUDIO_CHUNK_BYTES,createVault,unlockVault,
  verifyVaultKey,sealRecord,openRecord,sealAudioChunk,openAudioChunk,planSync});
});
