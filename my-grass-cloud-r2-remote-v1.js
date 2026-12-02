/* MY GRASS CLOUD — consent-gated browser remote adapter for encrypted R2 voice.
 * Does not auto-start or read resident cookies. Caller must verify the active user.
 * No plaintext voice, vault passphrase, or credentials go through the server API.
 */
(function(root,factory){
 'use strict';
 const api=factory(root?.BudaoGrassCloud||(typeof require==='function'?require('./my-grass-cloud-v1.js'):null));
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BudaoGrassCloudR2Remote=api;
})(typeof globalThis==='object'?globalThis:null,function(Cloud){
 'use strict';
 if(!Cloud)throw Error('缺少 MY GRASS CLOUD 设备端加密引擎');
 const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const SHA=/^[a-f0-9]{64}$/i,MAX_CHUNK=Cloud.AUDIO_CHUNK_BYTES+16;
 const endpoint='/api/my-grass-cloud';
 const digest=async bytes=>{
  const c=(typeof globalThis==='object'&&globalThis.crypto?.subtle)?globalThis.crypto:
   (typeof require==='function'?require('node:crypto').webcrypto:null);
  if(!c?.subtle)throw Error('浏览器不支持音频完整性校验');
  const hash=await c.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 };
 function decode(v){
  if(typeof v!=='string'||v.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(v)||v.length>Math.ceil(MAX_CHUNK/3)*4+4)
   throw Error('加密原声编码不合法');
  return typeof Buffer!=='undefined'?new Uint8Array(Buffer.from(v,'base64')):Uint8Array.from(atob(v),x=>x.charCodeAt(0));
 }
 function encode(bytes){
  if(typeof Buffer!=='undefined')return Buffer.from(bytes).toString('base64');
  let x='';for(let i=0;i<bytes.length;i+=8192)x+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(x);
 }
 function uuid(v){if(typeof v!=='string'||!UUID.test(v))throw Error('原声身份标识无效');return v.toLowerCase()}
 function signedUrl(value){
  const url=new URL(value);
  if(url.protocol!=='https:'||url.username||url.password||
   !/^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/i.test(url.host)||!url.searchParams.has('X-Amz-Signature'))
   throw Error('云端地址不符合受保护的私有对象存储规则');
  return url.toString();
 }
 function makeRemote({owner,key,ownerIsCurrent,fetchImpl}={}){
  const id=uuid(owner);
  if(typeof ownerIsCurrent!=='function')throw Error('必须从牧场会话检查当前用户');
  const send=fetchImpl||(typeof globalThis==='object'?globalThis.fetch:null);
  if(typeof send!=='function')throw Error('没有可用的网络能力');
  if(!key||key.algorithm?.name!=='AES-GCM'||key.extractable)throw Error('私人密钥尚未解锁');
  const knownManifests=new Map();
  function check(){if(ownerIsCurrent()!==id)throw Error('登录账号已变更，停止私人原声同步')}
  async function call(method,params,body){
   check();
   const url=endpoint+(params?'?'+new URLSearchParams(params):'');
   const response=await send(url,{method,credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',
    headers:method==='POST'?{'Content-Type':'application/json'}:{},
    ...(method==='POST'?{body:JSON.stringify(body)}:{})});
   check();
   let value;try{value=await response.json()}catch(_){throw Error('云端音频响应无效')}
   if(!response.ok||!value?.ok){
    const err=new Error('加密原声同步未完成：'+String(value?.reason||response.status));
    err.status=response.status;throw err;
   }
   return value;
  }
  async function hasChunk(audioId,index,sha256){
   const a=uuid(audioId);
   if(!Number.isSafeInteger(index)||index<0||index>=16||!SHA.test(sha256||''))throw Error('分片身份无效');
   const status=await call('GET',{action:'audioStatus',audioId:a,index});
   return status.verified===true&&status.sha256===sha256;
  }
  async function putChunk(audioId,index,chunk){
   const a=uuid(audioId);
   if(chunk?.audioId!==a||chunk.index!==index||!SHA.test(chunk.sha256||''))throw Error('原声分片不属于当前音频');
   const ciphertext=decode(chunk.ciphertext);
   if(ciphertext.length<17||ciphertext.length>MAX_CHUNK||await digest(ciphertext)!==chunk.sha256)
    throw Error('加密原声分片的本地摘要不一致');
   const lease=await call('POST',null,{action:'audioLease',operation:'upload',
    audioId:a,index,sha256:chunk.sha256,size:ciphertext.length});
   if(lease.alreadyVerified)return;
   if(lease.method!=='PUT')throw Error('云端上传权限无效');
   check();
   const uploaded=await send(signedUrl(lease.url),{method:'PUT',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    headers:lease.headers,body:ciphertext});
   check();
   if(!uploaded.ok)throw Error('加密分片上传失败，已保留断点缓存');
   const verification=await call('POST',null,{action:'audioVerify',audioId:a,index});
   if(verification.verified!==true)throw Error('云端尚未确认加密原声');
  }
  async function commitManifest(manifest){
   if(manifest?.owner!==id||!UUID.test(manifest.audioId||'')||
    !Array.isArray(manifest.chunks)||!SHA.test(manifest.originalSha256||''))
    throw Error('私人音频清单身份不完整');
   const audioId=uuid(manifest.audioId);
   const parts=manifest.chunks.map(({index,size,sha256})=>({index,size: size+16,sha256}));
   // Each AES-GCM cipher chunk is plaintext size + 16-byte authentication tag.
   const answer=await call('POST',null,{action:'audioCommit',audioId,parts,originalSha256:manifest.originalSha256});
   if(answer.verified!==true||answer.chunks!==parts.length||
    answer.originalSha256!==manifest.originalSha256)throw Error('云端录音尚未完全验证');
   const sealed=await Cloud.sealRecord({key,owner:id,id:audioId,kind:'manifest',data:manifest});
   try{
    await call('POST',null,{action:'commit',expectedRevision:0,...sealed});
   }catch(e){
    if(e?.status!==409)throw e;
    const present=await call('GET',{action:'get',recordId:audioId});
    if(present.record?.deleted||present.record?.kind!=='manifest')
     throw Error('云端已存在不兼容的原声清单');
    const old=await Cloud.openRecord({owner:id,key,record:present.record});
    if(JSON.stringify(old)!==JSON.stringify(manifest))throw Error('云端已存在不同内容的原声清单');
   }
   knownManifests.set(audioId,manifest);
   return answer;
  }
  async function getManifest(audioId){
   const a=uuid(audioId),answer=await call('GET',{action:'get',recordId:a});
   if(answer.record?.deleted||answer.record?.kind!=='manifest')throw Error('原声云端清单未完成');
   const manifest=await Cloud.openRecord({key,owner:id,record:answer.record});
   if(manifest?.owner!==id||manifest.audioId!==a||!Array.isArray(manifest.chunks))
    throw Error('原声清单属于其他用户或已损坏');
   knownManifests.set(a,manifest);
   return manifest;
  }
  async function downloadChunk(audioId,index){
   const a=uuid(audioId),manifest=knownManifests.get(a),chunk=manifest?.chunks?.[index];
   if(!chunk||chunk.index!==index||!SHA.test(chunk.sha256||''))throw Error('请先在本机验证加密原声清单');
   const lease=await call('POST',null,{action:'audioLease',operation:'download',audioId:a,index});
   if(lease.method!=='GET'||lease.sha256!==chunk.sha256||lease.size!==chunk.size+16)
    throw Error('原声云端分片声明不匹配');
   check();
   const response=await send(signedUrl(lease.url),{method:'GET',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
   check();
   if(!response.ok)throw Error('无法读取云端密文原声');
   const ciphertext=new Uint8Array(await response.arrayBuffer());
   if(ciphertext.length!==lease.size||ciphertext.length>MAX_CHUNK||
    await digest(ciphertext)!==chunk.sha256)throw Error('下载的加密原声完整性校验失败');
   return {audioId:a,index,size:chunk.size,nonce:chunk.nonce,sha256:chunk.sha256,ciphertext:encode(ciphertext)};
  }
  return Object.freeze({hasChunk,putChunk,commitManifest,getManifest,downloadChunk});
 }
 return Object.freeze({makeRemote});
});
