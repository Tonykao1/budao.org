/* MY GRASS CLOUD private audio leases: never routes before parent auth and legal gates. */
'use strict';
const {sendJson}=require('./http');
const signer=require('./my-grass-r2-presign');
const defaultStore=require('./my-grass-cloud-audio-store');
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SHA=/^[a-f0-9]{64}$/;
const MAX_SIZE=2097168,MAX_ORIGINAL_BYTES=20*1024*1024;
function enabled(env=process.env){
 return env.VERCEL_ENV==='production'&&env.MY_GRASS_CLOUD_ENABLED==='1'&&
  env.MY_GRASS_CLOUD_REGION_APPROVED==='1'&&env.MY_GRASS_CLOUD_LEGAL_REVIEWED==='1'&&
  env.MY_GRASS_AUDIO_STORE_APPROVED==='1';
}
function uuid(id){if(typeof id!=='string'||!UUID.test(id))throw Error('invalid_audio_id');return id.toLowerCase()}
function indexOf(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<0||n>=16)throw Error('invalid_audio_index');return n}
function chunkRequest(body){
 const audioId=uuid(body?.audioId),index=indexOf(body?.index);
 const size=Number(body?.size),sha256=body?.sha256;
 if(!Number.isSafeInteger(size)||size<17||size>MAX_SIZE||typeof sha256!=='string'||!SHA.test(sha256))
  throw Error('invalid_chunk_claim');
 return {audioId,index,size,sha256};
}
function manifestRequest(body){
 const audioId=uuid(body?.audioId),items=body?.parts,originalSha256=body?.originalSha256;
 if(!Array.isArray(items)||items.length<1||items.length>16||
   typeof originalSha256!=='string'||!SHA.test(originalSha256))throw Error('invalid_audio_manifest');
 let total=0;
 const parts=items.map((p,i)=>{
  if(indexOf(p?.index)!==i||!Number.isSafeInteger(p?.size)||p.size<17||p.size>MAX_SIZE||
    typeof p.sha256!=='string'||!SHA.test(p.sha256))throw Error('invalid_audio_manifest');
  total+=p.size;return {index:i,size:p.size,sha256:p.sha256};
 });
 if(total>MAX_ORIGINAL_BYTES+16*16)throw Error('audio_manifest_too_large');
 return {audioId,parts,originalSha256};
}
function makeHandler({store=defaultStore,sign=signer.signature,fetchImpl=globalThis.fetch,gate=enabled}={}){
 async function handle({owner,method,url,body,response}){
  if(!gate())return sendJson(response,503,{ok:false,reason:'audio_cloud_disabled'});
  try{
   const resident=uuid(owner);
   const action=method==='GET'?url.searchParams.get('action'):body?.action;
   if(method==='GET'&&action==='audioStatus'){
    const audioId=uuid(url.searchParams.get('audioId')),index=indexOf(url.searchParams.get('index'));
    const part=await store.getPart(resident,audioId,index);
    return sendJson(response,200,{ok:true,verified:part?.verified===true,sha256:part?.verified?part.sha256:null});
   }
   if(method==='POST'&&action==='audioLease'){
    const operation=body.operation;
    if(operation==='upload'){
     const part=chunkRequest(body);
     const result=sign({method:'PUT',owner:resident,audioId:part.audioId,index:part.index,
      sha256:part.sha256,contentLength:part.size,expiresSeconds:45});
     if(!await store.reserveOperation())return sendJson(response,429,{ok:false,reason:'operation_quota_exhausted'});
     const reserved=await store.reservePart(resident,part);
     if(!reserved)return sendJson(response,409,{ok:false,reason:'audio_part_already_exists_with_other_bytes'});
     return sendJson(response,200,{ok:true,method:result.method,url:result.url,headers:result.headers,
      expiresAt:result.expiresAt,alreadyVerified:reserved.verified});
    }
    if(operation==='download'){
     const audioId=uuid(body.audioId),index=indexOf(body.index);
     const part=await store.getPart(resident,audioId,index);
     if(!part?.verified)return sendJson(response,404,{ok:false,reason:'audio_part_not_verified'});
     const result=sign({method:'GET',owner:resident,audioId,index,sha256:part.sha256,expiresSeconds:45});
     if(!await store.reserveOperation())return sendJson(response,429,{ok:false,reason:'operation_quota_exhausted'});
     return sendJson(response,200,{ok:true,method:result.method,url:result.url,headers:result.headers,
      expiresAt:result.expiresAt,sha256:part.sha256,size:part.size});
    }
    return sendJson(response,400,{ok:false,reason:'invalid_audio_operation'});
   }
   if(method==='POST'&&action==='audioVerify'){
    const audioId=uuid(body?.audioId),index=indexOf(body?.index);
    const part=await store.getPart(resident,audioId,index);
    if(!part)return sendJson(response,404,{ok:false,reason:'audio_part_not_reserved'});
    if(part.verified)return sendJson(response,200,{ok:true,verified:true});
    const signed=sign({method:'HEAD',owner:resident,audioId,index,sha256:part.sha256,expiresSeconds:30});
    if(!await store.reserveOperation())return sendJson(response,429,{ok:false,reason:'operation_quota_exhausted'});
    if(typeof fetchImpl!=='function')return sendJson(response,503,{ok:false,reason:'r2_unavailable'});
    const check=await fetchImpl(signed.url,{method:'HEAD',redirect:'error',cache:'no-store'});
    if(!check.ok)return sendJson(response,409,{ok:false,reason:'audio_part_not_present'});
    const length=Number(check.headers.get('content-length'));
    const checksum=check.headers.get('x-amz-checksum-sha256');
    const expected=Buffer.from(part.sha256,'hex').toString('base64');
    if(!Number.isSafeInteger(length)||length!==part.size||checksum!==expected)
     return sendJson(response,409,{ok:false,reason:'audio_part_integrity_not_confirmed'});
    if(!await store.markVerified(resident,{audioId,index,sha256:part.sha256,size:part.size}))
     return sendJson(response,409,{ok:false,reason:'audio_part_changed'});
    return sendJson(response,200,{ok:true,verified:true});
   }
   if(method==='POST'&&action==='audioCommit'){
    const manifest=manifestRequest(body),stored=await store.listParts(resident,manifest.audioId);
    if(stored.length!==manifest.parts.length||stored.some((row,i)=>
      !row.verified||row.index!==manifest.parts[i].index||
      row.sha256!==manifest.parts[i].sha256||row.size!==manifest.parts[i].size))
     return sendJson(response,409,{ok:false,reason:'audio_parts_incomplete'});
    // The original SHA comes from the client: echo-only, never a substitute for
    // the final SHA verification performed on the downloading device.
    return sendJson(response,200,{ok:true,verified:true,originalSha256:manifest.originalSha256,chunks:stored.length});
   }
   return sendJson(response,400,{ok:false,reason:'unknown_audio_action'});
  }catch(e){
   if(/^(invalid_audio_|invalid_chunk_|audio_manifest_)/.test(String(e?.message||'')))
    return sendJson(response,400,{ok:false,reason:e.message});
   if(String(e?.code||'')==='23514')
    return sendJson(response,429,{ok:false,reason:'audio_storage_quota_exhausted'});
   console.error('my-grass-audio-lease',String(e?.code||'unavailable'));
   return sendJson(response,503,{ok:false,reason:'audio_cloud_unavailable'});
  }
 }
 return handle;
}
module.exports={makeHandler,enabled,_test:{uuid,indexOf,chunkRequest,manifestRequest}};
