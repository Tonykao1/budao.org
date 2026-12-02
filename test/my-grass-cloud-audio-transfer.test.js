'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const Cloud=require('../my-grass-cloud-v1.js');
const Voice=require('../my-grass-cloud-audio-transfer-v1.js');
const OWNER='11111111-2222-3333-4444-555555555555';
const ID='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const PHRASE='a strong synthetic cloud voice recovery phrase';
function setup(){
 let checkpoint=null,manifest=null,failAt=1,uploadCalls=0,localStored=null;
 const uploaded=new Map();
 const journal={
  async load(){return checkpoint},
  async save(_,value){checkpoint=value},
  async markUploaded(_,result){if(!checkpoint||result.manifest.originalSha256!==checkpoint.originalSha256)return false;return true},
  get checkpoint(){return checkpoint}
 };
 const remote={
  async hasChunk(id,index,sha){return uploaded.get(index)?.sha256===sha},
  async putChunk(id,index,chunk){
   uploadCalls++;
   if(index===failAt){failAt=-1;throw Error('network interrupted')}
   uploaded.set(index,chunk);
  },
  async commitManifest(proposed){
   if(proposed.chunks.some(x=>uploaded.get(x.index)?.sha256!==x.sha256))throw Error('not fully uploaded');
   manifest=proposed;
   return {verified:true,originalSha256:proposed.originalSha256,chunks:proposed.chunks.length};
  },
  async getManifest(){return manifest},
  async downloadChunk(id,index){return uploaded.get(index)},
  failOnlyOnce(){failAt=1},
  setStoredChunk(index,chunk){uploaded.set(index,chunk)},
  get manifest(){return manifest},
  get uploadCalls(){return uploadCalls}
 };
 const local={
  async saveIfAbsent(id,{bytes,mimeType,originalSha256}){
   if(localStored)return false;
   localStored={id,bytes,mimeType,originalSha256};return true;
  },
  get stored(){return localStored}
 };
 return {journal,remote,local};
}
test('resumable encrypted two-part voice upload survives interruption and restores identical master',async()=>{
 const {key,descriptor}=await Cloud.createVault({owner:OWNER,passphrase:PHRASE});
 const phoneKey=await Cloud.unlockVault({owner:OWNER,passphrase:PHRASE,descriptor});
 const original=crypto.randomBytes(Cloud.AUDIO_CHUNK_BYTES+37);
 const {journal,remote,local}=setup();
 await assert.rejects(Voice.upload({owner:OWNER,audioId:ID,key,blob:original,mimeType:'audio/webm',journal,remote}),/network interrupted/);
 assert.equal(journal.checkpoint.chunks.length,2);
 const originalCipher0=journal.checkpoint.chunks[0].ciphertext;
 const info=await Voice.upload({owner:OWNER,audioId:ID,key,blob:original,mimeType:'audio/webm',journal,remote});
 assert.equal(info.verified,true);assert.equal(info.parts,2);
 assert.equal(journal.checkpoint.chunks[0].ciphertext,originalCipher0);
 const restored=await Voice.download({owner:OWNER,audioId:ID,key:phoneKey,remote,local});
 assert.equal(restored.size,original.length);
 assert.deepEqual(Buffer.from(local.stored.bytes),original);
 await assert.rejects(Voice.download({owner:OWNER,audioId:ID,key:phoneKey,remote,local}),/未覆盖/);
});
test('restoring wrong owner or corrupted encrypted chunk fails before writing local original',async()=>{
 const {key}=await Cloud.createVault({owner:OWNER,passphrase:PHRASE});
 const {journal,remote,local}=setup();
 const original=Buffer.from('synthetic single audio chunk');
 await Voice.upload({owner:OWNER,audioId:ID,key,blob:original,mimeType:'audio/mp4',journal,remote});
 await assert.rejects(Voice.download({owner:'99999999-2222-3333-4444-555555555555',audioId:ID,key,remote,local}),/不属于当前账号/);
 const encrypted=await remote.downloadChunk(ID,0);
 remote.setStoredChunk(0,{...encrypted,ciphertext:encrypted.ciphertext.slice(0,-2)+'AA'});
 await assert.rejects(Voice.download({owner:OWNER,audioId:ID,key,remote,local}),/不完整|编码|错误|损坏/);
 assert.equal(local.stored,null);
});
test('retry refuses a different local original with the same recording ID',async()=>{
 const {key}=await Cloud.createVault({owner:OWNER,passphrase:PHRASE});
 const {journal,remote}=setup();
 const original=Buffer.from('a synthetic original clip');
 await Voice.upload({owner:OWNER,audioId:ID,key,blob:original,mimeType:'audio/mp4',journal,remote});
 await assert.rejects(Voice.upload({owner:OWNER,audioId:ID,key,blob:Buffer.from('a different original clip'),mimeType:'audio/mp4',journal,remote}),/禁止覆盖/);
});
