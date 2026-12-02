'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const html=read('pasture-preview/my-grass-audio-device-acceptance.html');
const renderer=read('pasture-preview/my-grass-audio-render-v1.js');
const main=read('pasture-preview/my-grass-v1.js');
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
test('the Preview real-device audio QA page has runnable browser JavaScript',()=>{
 assert.ok(script&&script.length>5000,'expected full on-device QA script');
 assert.doesNotThrow(()=>new Function(script));
 assert.match(html,/script src="\/pasture-preview\/my-grass-audio-render-v1\.js"/);
 assert.match(script,/MyGrassAudioRender\.render\(originalBlob,settings,window\)/);
});
test('hardware capture requires a user click, prompts for microphone, and never sends voice to server',()=>{
 assert.match(script,/\$\('start'\)\.addEventListener\('click',start\)/);
 assert.match(script,/navigator\.mediaDevices\.getUserMedia/);
 assert.match(script,/new MediaRecorder\(stream/);
 assert.match(script,/recorder\.onstop=finished/);
 assert.match(script,/new Blob\(parts,/);
 assert.match(html,/不上传、不分享、不自动发表任何录音/);
 assert.doesNotMatch(script,/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\.sendBeacon\s*\(|\bFormData\b/);
 assert.doesNotMatch(html,/<form\b|type="file"/i);
});
test('QA uses its own IndexedDB, and compares raw byte hashes before claiming restore success',()=>{
 assert.match(script,/DB_NAME='mygrass-audio-device-acceptance-v1'/);
 assert.match(script,/indexedDB\.open\(DB_NAME,1\)/);
 assert.match(script,/tx\.objectStore\('audio'\)\.put\(record\)/);
 assert.match(script,/SHA-256/);
 assert.match(script,/sha\(recovered\.blob\)===checksum/);
 assert.match(script,/await sha\(saved\.blob\)===saved\.sha256/);
 assert.match(script,/await dbDelete\(\)/);
 assert.doesNotMatch(main,/mygrass-audio-device-acceptance-v1/,'test database is isolated from real audio IDB');
});
test('QA uses all four native DSP renders with a dry baseline and immutable audio master',()=>{
 for(const item of ['旁路','降噪','EQ','压缩','混响'])
  assert.ok(script.includes("['"+item+"'"),'missing '+item);
 for(const kind of ['dspDenoise','dspEq','dspComp','dspReverb'])
  assert.ok(script.includes("'"+kind+"'"),'missing metric '+kind);
 assert.match(script,/rawBefore===await sha\(originalBlob\)/);
 assert.match(script,/getUint32\(24,true\)!==16000/);
 assert.match(script,/getUint16\(22,true\)!==1/);
 assert.match(script,/getUint16\(34,true\)!==16/);
 assert.match(renderer,/const OfflineCtor=context\.OfflineAudioContext/);
});
test('real device pass/fail is never self-certified from automatic tests alone',()=>{
 for(const id of ['speakerJudgement','actualJourney','actualRetake','actualDsp','actualRestore'])
  assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(script,/tests\.speaker=\$\('speakerJudgement'\)\.value/);
 assert.match(script,/const verified=critical\.every\(id=>tests\[id\]==='pass'\)/);
 assert.match(html,/逐节定位、暂停与重录/);
 assert.match(html,/自动程序可验证处理成功/);
 assert.match(html,/不能代替听感验收/);
 assert.match(html,/跨设备恢复单独阻断验收/);
 assert.match(script,/尚未实现；仍阻断第一阶段正式上线/);
});
test('all explicitly referenced DOM controls exist',()=>{
 const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 const references=[...script.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
 assert.ok(references.length>15);
 for(const id of references)assert.ok(ids.has(id),'missing HTML control id '+id);
});

test('DSP renderer works with its two-argument production API (no undefined factory root)',async()=>{
 const renderer=require('../pasture-preview/my-grass-audio-render-v1.js');
 const sample=new Blob([new Uint8Array([82,73,70,70,0])],{type:'audio/wav'});
 await assert.rejects(renderer.render(sample,{}),/此浏览器不支持离线音频处理/);
 assert.doesNotMatch(read('pasture-preview/my-grass-audio-render-v1.js'),/context=root\)/);
});
