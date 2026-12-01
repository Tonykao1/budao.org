/* BUDAO My Grass: encrypted, portable personal-archive backup codec.
 * Pure module. It does not read cookies, touch storage, or send a network request.
 * Cross-device restore requires an explicit user-supplied encrypted file and passphrase.
 * NOT cloud sync or an automatic backup.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassPrivateBackup=api;
})(typeof globalThis!=='undefined'?globalThis:null,function(){
 'use strict';
 const KIND='budao-my-grass-encrypted-backup';
 const VERSION=1, ITERATIONS=310000, MAX_BYTES=64*1024*1024, MAX_ITEMS=256;
 const AAD='BUDAO:my-grass:portable-backup:v1';
 const UTF8=new TextEncoder();
 function cryptoProvider(){
  if(typeof globalThis!=='undefined'&&globalThis.crypto?.subtle&&globalThis.crypto?.getRandomValues)return globalThis.crypto;
  if(typeof require==='function')return require('node:crypto').webcrypto;
  throw Error('浏览器不支持安全加密，请勿导出未加密的私人原声。');
 }
 function base64(bytes){
  if(typeof Buffer!=='undefined')return Buffer.from(bytes).toString('base64');
  let result='';for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(result);
 }
 function unbase64(value){
  if(typeof value!=='string'||value.length>Math.ceil(MAX_BYTES*1.5)*2||!/^[A-Za-z0-9+/]*={0,2}$/.test(value)||value.length%4!==0)throw Error('备份文件编码无效');
  if(typeof Buffer!=='undefined')return Uint8Array.from(Buffer.from(value,'base64'));
  const decoded=atob(value),out=new Uint8Array(decoded.length);
  for(let i=0;i<decoded.length;i++)out[i]=decoded.charCodeAt(i);
  return out;
 }
 function scopeOK(v){return typeof v==='string'&&/^pasture-resident-[a-f0-9-]{36}$/i.test(v);}
 function assertScope(scope){if(!scopeOK(scope))throw Error('没有可信的牧场居民身份');}
 function assertPassphrase(passphrase){
  if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>1024)
   throw Error('备份口令长度须为12至1024字符');
 }
 async function digest(bytes){
  const hash=await cryptoProvider().subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 async function keyFor(passphrase,salt,iterations){
  const provider=cryptoProvider();
  const base=await provider.subtle.importKey('raw',UTF8.encode(passphrase),{name:'PBKDF2'},false,['deriveKey']);
  return provider.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:iterations},
   base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 function audioIds(archive){
  if(!archive||archive.format!=='budao-my-grass'||archive.version!==2)throw Error('私人古卷格式不符合要求');
  if(!Array.isArray(archive.entries)||!Array.isArray(archive.micros)||
    !archive.currentDraft||typeof archive.currentDraft.id!=='string'||
    !archive.lightGraph||!Array.isArray(archive.lightGraph.relations)||!Array.isArray(archive.lightGraph.events)||
    (archive.lightGraph.bridges!==undefined&&!Array.isArray(archive.lightGraph.bridges))||
    archive.entries.length>5000||archive.micros.length>20000)
    throw Error('私人古卷内容结构不完整');
  const ids=new Set();
  const entries=[...(Array.isArray(archive.entries)?archive.entries:[]),archive.currentDraft].filter(Boolean);
  for(const entry of entries){
   const id=entry?.reading?.audioId;
   if(id){
    if(typeof id!=='string'||id.length>300)throw Error('原声标识无效');
    ids.add(id);
   }
  }
  if(ids.size>MAX_ITEMS)throw Error('备份音频数量过多');
  const declared=archive.audioManifest?.requiredAudioIds;
  if(!Array.isArray(declared)||declared.length!==ids.size||
     declared.some(v=>!ids.has(v))||new Set(declared).size!==ids.size)
   throw Error('古卷与原声清单不一致，拒绝生成不完整备份');
  return ids;
 }
 function checkArchive(archive,scope){
  assertScope(scope);if(archive?.identityScope!==scope)throw Error('档案所属身份不一致');
  const ids=audioIds(archive);
  for(const id of ids)if(!id.startsWith(scope+':'))throw Error('原声标识不属于当前牧场居民');
  return ids;
 }
 async function packRecordings(items,required){
  if(!Array.isArray(items)||items.length!==required.size)throw Error('原声数量不完整');
  let total=0;const seen=new Set(),packed=[];
  for(const row of items){
   if(!row||typeof row.id!=='string'||!required.has(row.id)||seen.has(row.id))
    throw Error('包含重复或非本人的原声标识');
   const bytes=row.bytes instanceof Uint8Array?row.bytes:new Uint8Array(row.bytes||[]);
   if(!bytes.length||bytes.length>20*1024*1024)throw Error('单段录音大小无效');
   total+=bytes.length;if(total>MAX_BYTES)throw Error('原声音频总量超出单份备份上限');
   if(typeof row.mimeType!=='string'||row.mimeType.length>100||!/^audio\/[a-z0-9.+_-]+(?:;[a-z0-9=;+._-]+)?$/i.test(row.mimeType))
    throw Error('原声音频格式无效');
   seen.add(row.id);
   packed.push({id:row.id,mimeType:row.mimeType,size:bytes.length,sha256:await digest(bytes),data:base64(bytes)});
  }
  return packed;
 }
 function bounds(envelope){
  if(!envelope||envelope.kind!==KIND||envelope.version!==VERSION||
    envelope.kdf?.name!=='PBKDF2'||envelope.kdf?.hash!=='SHA-256'||
    envelope.kdf?.iterations!==ITERATIONS||envelope.encryption?.name!=='AES-256-GCM')
   throw Error('备份版本或加密参数无效');
  const salt=unbase64(envelope.kdf.salt),iv=unbase64(envelope.encryption.iv),cipher=unbase64(envelope.ciphertext);
  if(salt.length!==16||iv.length!==12||cipher.length<16||cipher.length>MAX_BYTES*1.8)
   throw Error('备份长度或随机数无效');
  return {salt,iv,cipher};
 }
 async function seal({scope,archive,recordings,passphrase}){
  assertPassphrase(passphrase);
  const required=checkArchive(archive,scope);
  const audio=await packRecordings(recordings,required);
  const payload=UTF8.encode(JSON.stringify({scope,archive,audio,createdAt:new Date().toISOString()}));
  if(payload.length>MAX_BYTES*1.6)throw Error('备份文件过大');
  const provider=cryptoProvider(),salt=provider.getRandomValues(new Uint8Array(16)),iv=provider.getRandomValues(new Uint8Array(12));
  const key=await keyFor(passphrase,salt,ITERATIONS);
  const cipher=new Uint8Array(await provider.subtle.encrypt({name:'AES-GCM',iv,additionalData:UTF8.encode(AAD)},key,payload));
  return {kind:KIND,version:VERSION,kdf:{name:'PBKDF2',hash:'SHA-256',iterations:ITERATIONS,salt:base64(salt)},
   encryption:{name:'AES-256-GCM',iv:base64(iv)},ciphertext:base64(cipher)};
 }
 async function open({envelope,passphrase,expectedScope}){
  assertPassphrase(passphrase);assertScope(expectedScope);
  const {salt,iv,cipher}=bounds(envelope);
  const key=await keyFor(passphrase,salt,ITERATIONS);
  let data;
  try{
   const plain=await cryptoProvider().subtle.decrypt({name:'AES-GCM',iv,additionalData:UTF8.encode(AAD)},key,cipher);
   data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
  }catch(_){throw Error('口令错误，或备份文件已损坏');}
  if(data?.scope!==expectedScope)throw Error('备份属于其他牧场居民，拒绝恢复');
  const required=checkArchive(data.archive,expectedScope),rows=data.audio;
  if(!Array.isArray(rows)||rows.length!==required.size)throw Error('备份缺少录音');
  const seen=new Set(),audio=[];let total=0;
  for(const row of rows){
   if(!row||!required.has(row.id)||seen.has(row.id))throw Error('备份含无效或重复的录音');
   const bytes=unbase64(row.data);
   total+=bytes.length;
   if(total>MAX_BYTES||!bytes.length||bytes.length>20*1024*1024||row.size!==bytes.length||
     !row.mimeType||typeof row.mimeType!=='string'||row.mimeType.length>100||!/^audio\/[a-z0-9.+_-]+(?:;[a-z0-9=;+._-]+)?$/i.test(row.mimeType)||
     await digest(bytes)!==row.sha256)
    throw Error('录音内容不完整或校验失败，拒绝恢复');
   seen.add(row.id);audio.push({id:row.id,mimeType:row.mimeType,bytes});
  }
  return {scope:expectedScope,archive:data.archive,recordings:audio,createdAt:data.createdAt};
 }
 return Object.freeze({seal,open,KIND,VERSION,MAX_BYTES});
});
