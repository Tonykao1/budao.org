'use strict';
const RealCore=require('../pasture-preview/my-grass-core.js');
const test=require('node:test');
const assert=require('node:assert/strict');
const Cloud=require('../pasture-preview/my-grass-cloud-v1.js');
const Bridge=require('../pasture-preview/my-grass-cloud-legacy-bridge-v1.js');
const Restore=require('../pasture-preview/my-grass-cloud-legacy-restore-v1.js');
const Audio=require('../pasture-preview/my-grass-cloud-audio-transfer-v1.js');
const crypto=require('node:crypto');
const OWNER='11111111-2222-3333-4444-555555555555';
const FOREIGN='99999999-2222-3333-4444-555555555555',scope='pasture-resident-'+OWNER;
const VOICE=scope+':grass-original-17:grass-voice-18',PHRASE='synthetic cloud recovery only 2026 long passphrase';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function originalArchive(bytes){
 const metadata={audioId:VOICE,size:bytes.length,mimeType:'audio/webm',durationSeconds:2};
 return {format:'budao-my-grass',version:2,identityScope:scope,exportedAt:'2026-12-02T08:00:00Z',
  entries:[{id:'entry-1',reading:metadata,readingJourney:{status:'completed',book:'可',chapter:10,
   reference:'可 10:32',segments:[{verse:32,verseId:'MRK.10.32',startMs:0,endMs:2000}],
   audio:{...metadata},durationMs:2000},scripture:{reference:'可 10:32'},reflection:{text:'synthetic record'}}],
  currentDraft:{id:'current-draft',reading:{audioId:null,size:0},scripture:{reference:''},reflection:''},
  micros:[],lightGraph:{relations:[],events:[],bridges:[]},
  audioManifest:{included:false,requiredAudioIds:[VOICE]}};
}
async function fixture(){
 const original=crypto.randomBytes(1234),archive=originalArchive(original);
 const {key,descriptor}=await Cloud.createVault({owner:OWNER,passphrase:PHRASE});
 const plan=await Bridge.buildPlan({scope,archive}),records=new Map();
 for(const row of plan.records)records.set(row.recordId,{...await Cloud.sealRecord({
  owner:OWNER,key,id:row.recordId,kind:row.kind,data:row.data}),revision:1});
 const id=plan.voiceRefs[0].cloudAudioId;
 const cipher=await Cloud.sealAudioChunk({key,owner:OWNER,audioId:id,index:0,bytes:original});
 const manifest={version:1,owner:OWNER,audioId:id,size:original.length,mimeType:'audio/webm',
  originalSha256:sha(original),chunks:[{index:0,size:original.length,nonce:cipher.nonce,sha256:cipher.sha256}]};
 const transport={async status(){return {vault:descriptor}},
  async get(recordId){return records.get(recordId)||null}};
 const remote={async getManifest(audioId){if(audioId!==id)throw Error('unexpected audio');return manifest},
  async downloadChunk(audioId,i){if(audioId!==id||i!==0)throw Error('missing chunk');return cipher}};
 return {original,archive,plan,transport,remote,key,records,manifest,cipher};
}
function normalization(j){return RealCore.normalizeReadingJourney(j)}
test('new device verifies cloud folio and voice, preserving original legacy ID and complete verse timeline',async()=>{
 const x=await fixture(),known=[];
 const recovered=await Restore.prepare({scope,key:x.key,transport:x.transport,remote:x.remote,
  ownerIsCurrent:()=>OWNER,normalizeJourney:normalization});
 assert.equal(recovered.stage,'verified-in-memory');
 assert.equal(recovered.verifiedVoiceMasters,1);
 assert.equal(recovered.verifiedVoiceBytes,x.original.length);
 assert.equal(recovered.recordings[0].id,VOICE);
 assert.equal(recovered.recordings[0].cloudId,x.plan.voiceRefs[0].cloudAudioId);
 assert.deepEqual(Buffer.from(recovered.recordings[0].bytes),x.original);
 assert.equal(recovered.archive.entries[0].readingJourney.segments[0].endMs,2000);
 assert.equal(known.length,0);
});
test('wrong key, wrong identity, missing or modified original rejects before any local write',async()=>{
 const x=await fixture();
 await assert.rejects(Restore.prepare({scope,key:x.key,transport:x.transport,remote:x.remote,
  ownerIsCurrent:()=>FOREIGN,normalizeJourney:normalization}),/身份/);
 const bad=await Cloud.createVault({owner:OWNER,passphrase:'other long synthetic passphrase 2026'});
 await assert.rejects(Restore.prepare({scope,key:bad.key,transport:x.transport,remote:x.remote,
  ownerIsCurrent:()=>OWNER,normalizeJourney:normalization}),/密钥错误|不一致/);
 const missing={...x.transport,async get(id){return id===x.plan.records[0].recordId?null:x.transport.get(id)}};
 await assert.rejects(Restore.prepare({scope,key:x.key,transport:missing,remote:x.remote,
  ownerIsCurrent:()=>OWNER,normalizeJourney:normalization}),/缺失/);
 const corruptRemote={...x.remote,async downloadChunk(){return {...x.cipher,sha256:'f'.repeat(64)}}};
 await assert.rejects(Restore.prepare({scope,key:x.key,transport:x.transport,remote:corruptRemote,
  ownerIsCurrent:()=>OWNER,normalizeJourney:normalization}),/不一致|完整性|损坏/);
});
test('timeline mismatch blocks before audio download and cannot fabricate missing verse boundaries',async()=>{
 const x=await fixture(),plan=x.plan;
 const entry=plan.records.find(row=>row.data?.category==='legacy-entry');
 entry.data.entry.readingJourney.audio.audioId=scope+':WRONG';
 const altered=await Cloud.sealRecord({owner:OWNER,key:x.key,id:entry.recordId,kind:entry.kind,data:entry.data});
 x.records.set(entry.recordId,{...altered,revision:2});
 let calls=0;
 await assert.rejects(Restore.prepare({scope,key:x.key,transport:x.transport,
  remote:{...x.remote,async downloadChunk(){calls++;return x.cipher}},
  ownerIsCurrent:()=>OWNER,normalizeJourney:normalization}),/轨迹|绑定/);
 assert.equal(calls,0);
});
test('byte size mismatch blocks restoration of corrupted legacy metadata',async()=>{
 const x=await fixture();
 const entry=x.plan.records.find(row=>row.data.category==='legacy-entry');
 entry.data.entry.reading.size=x.original.length+1;
 entry.data.entry.readingJourney.audio.size=x.original.length+1;
 x.records.set(entry.recordId,{...await Cloud.sealRecord({owner:OWNER,key:x.key,id:entry.recordId,kind:entry.kind,data:entry.data}),revision:2});
 await assert.rejects(Restore.prepare({scope,key:x.key,transport:x.transport,remote:x.remote,
  ownerIsCurrent:()=>OWNER,normalizeJourney:normalization}),/字节数/);
});
test('logout while awaiting cloud response aborts without downloading voice',async()=>{
 const x=await fixture();let active=OWNER,calls=0;
 const wrapped={...x.transport,async get(id){const result=await x.transport.get(id);active=FOREIGN;return result}};
 await assert.rejects(Restore.prepare({scope,key:x.key,transport:wrapped,
  remote:{...x.remote,async downloadChunk(){calls++;return x.cipher}},
  ownerIsCurrent:()=>active,normalizeJourney:normalization}),/身份/);
 assert.equal(calls,0);
});
