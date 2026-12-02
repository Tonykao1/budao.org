'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Bridge=require('../pasture-preview/my-grass-cloud-legacy-bridge-v1.js');
const OWNER='11111111-2222-3333-4444-555555555555';
const OTHER='99999999-2222-3333-4444-555555555555';
const SCOPE='pasture-resident-'+OWNER;
const VOICE1=SCOPE+':grass-17600-1:grass-17601-2';
const VOICE2=SCOPE+':c0ef0000-aaaa-bbbb-cccc-111111111111:01999e11-f9e8-4d1a-bbbb-999999999999';
function archive(){
 return {format:'budao-my-grass',version:2,identityScope:SCOPE,exportedAt:'2026-12-02T00:00:00Z',
  entries:[{id:'entry-1',reading:{audioId:VOICE1,mimeType:'audio/webm'},scripture:{reference:'Mark 10:32',source:'esv',text:'ESV LICENSED TEST ONLY'},
   reflection:{text:'First synthetic private note'}},
   {id:'entry-2',reading:{audioId:null},scripture:{reference:'Mark 10:46',source:'own',text:'own translation'},
    reflection:{text:'Second synthetic note'}}],
  currentDraft:{id:'draft-1',reading:{audioId:VOICE2,mimeType:'audio/mp4'},
   scripture:{reference:'Mark 11:1',translation:'English Standard Version (ESV)',text:'ESV DRAFT TEXT'},
   reflection:'Today draft'},
  micros:[{id:'micro-1',text:'morning note'}],
  lightGraph:{relations:[{id:'r1'}],events:[{id:'e1'}],bridges:[]},
  audioManifest:{included:false,requiredAudioIds:[VOICE1,VOICE2]}};
}
test('stable UUIDv8 derivation from legacy voice is deterministic, owner scoped and domain-separated',async()=>{
 const id=await Bridge.stableId({owner:OWNER,type:'audio',legacyId:VOICE1});
 const again=await Bridge.stableId({owner:OWNER,type:'audio',legacyId:VOICE1});
 assert.equal(again,id);assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.notEqual(id,await Bridge.stableId({owner:OTHER,type:'audio',legacyId:VOICE1}));
 assert.notEqual(id,await Bridge.stableId({owner:OWNER,type:'entry',legacyId:VOICE1}));
 assert.equal(Bridge.ownerFromScope(SCOPE),OWNER);
});
test('migration preserves original voice references, entry order, original archive, strips licensed passage and rebuilds on another device',async()=>{
 const input=archive(),before=JSON.stringify(input);
 const first=await Bridge.buildPlan({scope:SCOPE,archive:input});
 const second=await Bridge.buildPlan({scope:SCOPE,archive:input});
 assert.deepEqual(first,second);
 assert.equal(first.owner,OWNER);
 assert.equal(first.metadata.entries,2);assert.equal(first.metadata.micros,1);
 assert.equal(first.metadata.voiceMasters,2);assert.equal(first.metadata.encryptedRecords,6);
 assert.ok(first.records.every(r=>r.kind==='folio'||r.kind==='insight'));
 assert.equal(first.voiceRefs[0].legacyAudioId,VOICE1);
 const restored=await Bridge.restoreArchive({scope:SCOPE,records:structuredClone(first.records)});
 assert.deepEqual(restored.entries.map(r=>r.id),input.entries.map(r=>r.id));
 assert.deepEqual(restored.micros,input.micros);
 assert.deepEqual(restored.lightGraph,input.lightGraph);
 assert.deepEqual(restored.audioManifest.requiredAudioIds,[VOICE1,VOICE2]);
 assert.equal(restored.currentDraft.scripture.text,'');
 assert.equal(restored.entries[0].scripture.text,'');
 assert.equal(restored.entries[1].scripture.text,'own translation');
 assert.equal(JSON.stringify(input),before,'the original device archive must remain untouched');
});
test('foreign owner and foreign recording are rejected before migration or restore',async()=>{
 const input=archive();
 await assert.rejects(Bridge.buildPlan({scope:'pasture-resident-'+OTHER,archive:input}),/不属于当前登录居民/);
 input.entries[0].reading.audioId='pasture-resident-'+OTHER+':draft:voice';
 input.audioManifest.requiredAudioIds[0]=input.entries[0].reading.audioId;
 await assert.rejects(Bridge.buildPlan({scope:SCOPE,archive:input}),/不属于本人的原声/);
});
test('restore rejects missing records and forged audio mapping without damaging the source',async()=>{
 const plan=await Bridge.buildPlan({scope:SCOPE,archive:archive()});
 const missing=structuredClone(plan.records).slice(0,-1);
 await assert.rejects(Bridge.restoreArchive({scope:SCOPE,records:missing}),/目录|数量不完整/);
 const forged=structuredClone(plan.records);
 const index=forged.find(r=>r.data.category==='legacy-index');
 index.data.voiceRefs[0].cloudAudioId='aaaaaaaa-bbbb-8ccc-8ddd-eeeeeeeeeeee';
 await assert.rejects(Bridge.restoreArchive({scope:SCOPE,records:forged}),/映射与古卷不一致/);
});
test('restore rejects incorrectly relabelled individual entry and duplicate metadata IDs',async()=>{
 const first=await Bridge.buildPlan({scope:SCOPE,archive:archive()});
 const tampered=structuredClone(first.records),entry=tampered.find(r=>r.data.category==='legacy-entry');
 entry.data.entry.id='different';
 await assert.rejects(Bridge.restoreArchive({scope:SCOPE,records:tampered}),/编号与原始内容不一致/);
 const input=archive();input.entries.push({...input.entries[0]});
 await assert.rejects(Bridge.buildPlan({scope:SCOPE,archive:input}),/重复/);
});
test('limit guard fails closed instead of partially migrating too many notes or oversized record',async()=>{
 const item=archive();
 item.entries=Array.from({length:254},(_,i)=>({id:'id-'+i,reading:{audioId:null}}));
 item.currentDraft.reading.audioId=null;item.audioManifest.requiredAudioIds=[];
 await assert.rejects(Bridge.buildPlan({scope:SCOPE,archive:item}),/容量上限/);
 const big=archive();big.entries[0].reflection.text='large'.repeat(10000);
 await assert.rejects(Bridge.buildPlan({scope:SCOPE,archive:big}),/24KB/);
});
test('invalid archive voice manifest is not silently repaired or omitted',async()=>{
 const input=archive();input.audioManifest.requiredAudioIds=[VOICE1];
 await assert.rejects(Bridge.buildPlan({scope:SCOPE,archive:input}),/不匹配/);
 const second=archive();second.audioManifest.requiredAudioIds=[VOICE1,VOICE1];
 await assert.rejects(Bridge.buildPlan({scope:SCOPE,archive:second}),/不匹配/);
});
