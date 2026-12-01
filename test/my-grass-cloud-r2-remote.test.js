'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const Cloud=require('../my-grass-cloud-v1.js');
const Audio=require('../my-grass-cloud-audio-transfer-v1.js');
const Remote=require('../my-grass-cloud-r2-remote-v1.js');
const OWNER='11111111-2222-3333-4444-555555555555';
const OTHER='99999999-2222-3333-4444-555555555555';
const ID='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const R2='https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/synthetic-test/';
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const phrase='synthetic encrypted R2 remote phrase for test only';
function server(){
 const reservations=new Map(),objects=new Map(),texts=new Map(),requests=[];
 let failNextPut=false;
 function response(status,data,other={}){
  return {ok:status>=200&&status<300,status,json:async()=>data,arrayBuffer:async()=>other.data?.buffer.slice(
   other.data.byteOffset,other.data.byteOffset+other.data.byteLength),
   headers:{get:k=>other.headers?.[k.toLowerCase()]??null}};
 }
 const fetchImpl=async (url,opt)=>{
  requests.push({url,method:opt.method,headers:opt.headers,body:opt.body});
  if(url.startsWith('/api/my-grass-cloud')){
   const request=new URL(url,'https://budao.org'),action=opt.method==='GET'?
    request.searchParams.get('action'):JSON.parse(opt.body).action;
   const body=opt.method==='GET'?Object.fromEntries(request.searchParams):JSON.parse(opt.body);
   if(action==='audioStatus'){
    const r=reservations.get(body.audioId+':'+body.index);
    return response(200,{ok:true,verified:r?.verified===true,sha256:r?.verified?r.sha256:null});
   }
   if(action==='audioLease'){
    const index=Number(body.index),key=body.audioId+':'+index;
    if(body.operation==='upload'){
     const prev=reservations.get(key);
     if(prev&&(prev.sha256!==body.sha256||prev.size!==body.size))return response(409,{reason:'audio_part_conflict'});
     if(!prev)reservations.set(key,{sha256:body.sha256,size:body.size,verified:false});
     return response(200,{ok:true,method:'PUT',url:R2+key+'?X-Amz-Signature=synthetic',headers:{
      'Content-Type':'application/octet-stream','x-amz-checksum-sha256':Buffer.from(body.sha256,'hex').toString('base64')
     },alreadyVerified:prev?.verified||false});
    }
    const row=reservations.get(key);
    if(!row?.verified)return response(404,{reason:'not_verified'});
    return response(200,{ok:true,method:'GET',url:R2+key+'?X-Amz-Signature=synthetic',
     sha256:row.sha256,size:row.size});
   }
   if(action==='audioVerify'){
    const key=body.audioId+':'+body.index,row=reservations.get(key),bytes=objects.get(key);
    if(!row||!bytes||bytes.length!==row.size||sha(bytes)!==row.sha256)return response(409,{reason:'not_verified'});
    row.verified=true;return response(200,{ok:true,verified:true});
   }
   if(action==='audioCommit'){
    const chunks=body.parts,valid=chunks.every(p=>{
     const r=reservations.get(body.audioId+':'+p.index);
     return r?.verified&&r.size===p.size&&r.sha256===p.sha256;
    });
    if(!valid)return response(409,{reason:'incomplete'});
    return response(200,{ok:true,verified:true,chunks:chunks.length,originalSha256:body.originalSha256});
   }
   if(action==='commit'){
    if(texts.has(body.recordId))return response(409,{reason:'revision_conflict'});
    texts.set(body.recordId,{...body,revision:1,deleted:false});return response(200,{ok:true,revision:1});
   }
   if(action==='get'){
    const record=texts.get(body.recordId);
    return record?response(200,{ok:true,record}):response(404,{reason:'not_found'});
   }
   throw Error('unexpected action: '+action);
  }
  if(url.startsWith(R2)){
   const key=new URL(url).pathname.split('/').pop(),value=key.split(':');
   assert.equal(value[0],ID);const part=reservations.get(key);
   if(opt.method==='PUT'){
    if(failNextPut){failNextPut=false;return response(502,{reason:'interrupted'})}
    const bytes=Buffer.from(opt.body);
    if(!part||part.size!==bytes.length||sha(bytes)!==part.sha256)return response(400,{reason:'invalid_checksum'});
    objects.set(key,bytes);return response(200,{ok:true});
   }
   if(opt.method==='GET'){
    const data=objects.get(key);
    if(!data)return response(404,{reason:'missing'});
    return response(200,null,{data});
   }
   throw Error('unsupported R2 method');
  }
  throw Error('unexpected URL '+url);
 };
 return {fetchImpl,requests,reservations,texts,failOnePut(){failNextPut=true}};
}
function journal(){
 let row=null;
 return {async load(){return row},async save(_,value){row=value},
  async markUploaded(){return true}};
}
test('Mac encrypted 2-part upload through API lease and R2; phone downloads original bytes from encrypted manifest',async()=>{
 const {key,descriptor}=await Cloud.createVault({owner:OWNER,passphrase:phrase});
 const phoneKey=await Cloud.unlockVault({owner:OWNER,passphrase:phrase,descriptor});
 const simulated=server();
 const mac=Remote.makeRemote({owner:OWNER,key,ownerIsCurrent:()=>OWNER,fetchImpl:simulated.fetchImpl});
 const phone=Remote.makeRemote({owner:OWNER,key:phoneKey,ownerIsCurrent:()=>OWNER,fetchImpl:simulated.fetchImpl});
 const original=crypto.randomBytes(Cloud.AUDIO_CHUNK_BYTES+13);
 const upload=await Audio.upload({owner:OWNER,audioId:ID,key,blob:original,mimeType:'audio/webm',remote:mac,journal:journal()});
 assert.equal(upload.verified,true);assert.equal(upload.parts,2);
 const protectedManifest=simulated.texts.get(ID);
 assert.ok(protectedManifest);
 assert.equal(protectedManifest.kind,'manifest');
 assert.ok(!JSON.stringify(protectedManifest).includes(upload.originalSha256));
 let saved=null;
 const result=await Audio.download({owner:OWNER,audioId:ID,key:phoneKey,remote:phone,
  local:{async saveIfAbsent(_,value){if(saved)return false;saved=value;return true}}});
 assert.equal(result.verified,true);
 assert.deepEqual(Buffer.from(saved.bytes),original);
 assert.ok(simulated.requests.filter(x=>x.url.startsWith(R2)&&x.method==='PUT').every(x=>
  !Buffer.from(x.body).includes(original.subarray(0,32))));
 assert.ok(simulated.requests.every(x=>![x.url,x.method,JSON.stringify(x.headers||{}),typeof x.body==='string'?x.body:''].join(' ').includes(phrase)));
});
test('R2 upload interruption retains encrypted journal and retries without replacing original',async()=>{
 const {key}=await Cloud.createVault({owner:OWNER,passphrase:phrase});
 const simulated=server(),remote=Remote.makeRemote({owner:OWNER,key,ownerIsCurrent:()=>OWNER,fetchImpl:simulated.fetchImpl});
 const snapshot=journal(),voice=crypto.randomBytes(32);
 simulated.failOnePut();
 await assert.rejects(Audio.upload({owner:OWNER,audioId:ID,key,blob:voice,mimeType:'audio/mp4',remote,journal:snapshot}),/上传失败/);
 const first=await snapshot.load();
 assert.equal(first.chunks.length,1);
 const result=await Audio.upload({owner:OWNER,audioId:ID,key,blob:voice,mimeType:'audio/mp4',remote,journal:snapshot});
 assert.equal(result.verified,true);
 assert.equal((await snapshot.load()).chunks[0].ciphertext,first.chunks[0].ciphertext);
});
test('switching resident identity halts all future signed requests',async()=>{
 const {key}=await Cloud.createVault({owner:OWNER,passphrase:phrase});
 const simulated=server();let active=OWNER;
 const remote=Remote.makeRemote({owner:OWNER,key,ownerIsCurrent:()=>active,fetchImpl:simulated.fetchImpl});
 active=OTHER;
 await assert.rejects(remote.hasChunk(ID,0,'1'.repeat(64)),/账号已变更/);
 assert.equal(simulated.requests.length,0);
});
