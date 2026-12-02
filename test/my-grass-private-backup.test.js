'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {seal,open,KIND}=require('../pasture-preview/my-grass-private-backup-v1.js');
const scope='pasture-resident-11111111-2222-3333-4444-555555555555';
const other='pasture-resident-99999999-2222-3333-4444-555555555555';
const passphrase='Example passphrase 2026! Never reuse this in production.';
const voice=Buffer.from('synthetic-test-audio-data-not-personal-voice','utf8');
function sample(){
 const a=scope+':draft-1:recording-1';
 const b=scope+':entry-2:recording-2';
 return {scope,archive:{
  format:'budao-my-grass',version:2,identityScope:scope,
  entries:[{id:'entry-2',reading:{audioId:b},reflection:{text:'仅模拟内容'}}],
  currentDraft:{id:'draft-1',reading:{audioId:a}},
  micros:[],lightGraph:{relations:[],events:[],bridges:[]},
  audioManifest:{requiredAudioIds:[b,a]},
 },recordings:[
  {id:a,mimeType:'audio/webm;codecs=opus',bytes:voice},
  {id:b,mimeType:'audio/mp4',bytes:Buffer.from([0,1,2,3,4,5,6,7])}
 ],passphrase};
}
test('round trip: complete owner-scoped archive and original audio restore with bytes unchanged',async()=>{
 const input=sample();
 const envelope=await seal(input);
 assert.equal(envelope.kind,KIND);assert.equal(envelope.version,1);
 assert.equal(envelope.kdf.iterations,310000);assert.equal(envelope.encryption.name,'AES-256-GCM');
 const restored=await open({envelope,expectedScope:scope,passphrase});
 assert.deepEqual(restored.archive,input.archive);
 assert.equal(restored.recordings.length,2);
 for(const original of input.recordings){
  const actual=restored.recordings.find(x=>x.id===original.id);
  assert.ok(actual);
  assert.deepEqual(Buffer.from(actual.bytes),Buffer.from(original.bytes));
  assert.equal(actual.mimeType,original.mimeType);
 }
});
test('backup envelope never contains plaintext voice, Scripture or resident identifier',async()=>{
 const envelope=await seal(sample()),text=JSON.stringify(envelope);
 for(const phrase of ['synthetic-test-audio-data','仅模拟内容','11111111-2222-3333-4444-555555555555'])
  assert.equal(text.includes(phrase),false);
 assert.ok(envelope.ciphertext.length>100);
});
test('wrong passphrase cannot decrypt, and foreign account cannot restore',async()=>{
 const envelope=await seal(sample());
 await assert.rejects(open({envelope,passphrase:'another secret phrase 2026!',expectedScope:scope}),/口令错误/);
 await assert.rejects(open({envelope,passphrase,expectedScope:other}),/其他牧场居民/);
});
test('tampered ciphertext, nonce or KDF parameters are rejected before use',async()=>{
 const envelope=await seal(sample());
 const corrupted={...envelope,ciphertext:(envelope.ciphertext[0]==='A'?'B':'A')+envelope.ciphertext.slice(1)};
 await assert.rejects(open({envelope:corrupted,passphrase,expectedScope:scope}),/口令错误|损坏/);
 const tamperedKdf={...envelope,kdf:{...envelope.kdf,iterations:1}};
 await assert.rejects(open({envelope:tamperedKdf,passphrase,expectedScope:scope}),/参数无效/);
 const tamperedIV={...envelope,encryption:{...envelope.encryption,iv:'a'}};
 await assert.rejects(open({envelope:tamperedIV,passphrase,expectedScope:scope}),/编码无效|随机数无效/);
});
test('refuses incomplete manifest, missing original voice, duplicate audio and wrong owner',async()=>{
 const one=sample();one.recordings.pop();
 await assert.rejects(seal(one),/数量不完整/);
 const two=sample();two.recordings[1].id=two.recordings[0].id;
 await assert.rejects(seal(two),/重复/);
 const three=sample();three.archive.identityScope=other;
 await assert.rejects(seal(three),/身份不一致/);
 const four=sample();four.archive.audioManifest.requiredAudioIds.pop();
 await assert.rejects(seal(four),/清单不一致/);
 const five=sample();five.archive.entries[0].reading.audioId=other+':other:voice';
 five.archive.audioManifest.requiredAudioIds[0]=other+':other:voice';
 five.recordings[1].id=other+':other:voice';
 await assert.rejects(seal(five),/标识不属于当前牧场居民/);
});
test('no server transmission or ambient storage access in portable codec',()=>{
 const source=fs.readFileSync(require.resolve('../pasture-preview/my-grass-private-backup-v1.js'),'utf8');
 assert.doesNotMatch(source,/\bfetch\s*\(|\bXMLHttpRequest\b|\blocalStorage\b|\bindexedDB\b/);
 assert.match(source,/AES-GCM/);assert.match(source,/PBKDF2/);
});
