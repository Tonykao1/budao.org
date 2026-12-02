'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=file=>fs.readFileSync(require.resolve('../'+file),'utf8');
test('Preview workstation loads all cloud dependencies in safe order before actual UI',()=>{
 const page=read('pasture-preview/function-zone.html');
 const order=['my-grass-cloud-v1.js','my-grass-cloud-sync-v1.js',
 'my-grass-cloud-audio-transfer-v1.js','my-grass-cloud-legacy-bridge-v1.js',
 'my-grass-cloud-r2-remote-v1.js','my-grass-cloud-legacy-restore-v1.js',
 'my-grass-cloud-legacy-store-v1.js','my-grass-v1.js'];
 let previous=0;
 for(const name of order){
  const i=page.indexOf('<script src="/pasture-preview/'+name+'"></script>');
  assert.ok(i>previous,'missing or misordered '+name);
  previous=i;
 }
});
test('manual cloud restore UI is guarded by existing resident entitlement and explicit confirmation',()=>{
 const ui=read('pasture-preview/my-grass-v1.js');
 assert.match(ui,/data-action="restore-cloud"/);
 assert.match(ui,/case 'restore-cloud':await restoreFromPrivateCloud\(\)/);
 assert.match(ui,/async function restoreFromPrivateCloud\(\)/);
 assert.match(ui,/if\(!backupIsEmpty\(\)\)throw Error\('当前古卷已有私人内容/);
 assert.match(ui,/const status=await transport\.status\(\)/);
 assert.match(ui,/const passphrase=await requestBackupPassphrase\('cloud'\)/);
 assert.ok(ui.indexOf('const status=await transport.status()')<ui.indexOf("requestBackupPassphrase('cloud')"));
 assert.match(ui,/const prepared=await Recovery\.prepare/);
 assert.match(ui,/normalizeJourney:C\.normalizeReadingJourney/);
 assert.match(ui,/if\(!window\.confirm\('已完成云端加密古卷/);
 assert.match(ui,/await Store\.stage\(\{scope:originalScope/);
 assert.match(ui,/await Store\.verifyJournal\(\{scope:originalScope/);
 assert.match(ui,/await Store\.clearJournal\(\{scope:originalScope/);
 assert.match(ui,/emitJourneyState\(\);\n    clearPlayer\(\)/);
 assert.match(ui,/if\(cloudRestoreBusy&&b\?\.dataset\?\.action!=='restore-cloud'\)/);
 assert.match(ui,/cloudRestoreBusy\|\|cloudPrepareBusy\?'disabled'/);
 assert.match(ui,/if\(guard\(\)!==owner\)/);
 assert.doesNotMatch(ui,/window\.prompt\(/);
});
test('legacy originals cannot be overwritten and cloud recovery journal permits crash restart',()=>{
 const ui=read('pasture-preview/my-grass-v1.js');
 const store=read('pasture-preview/my-grass-cloud-legacy-store-v1.js');
 assert.match(ui,/indexedDB\.open\(PREFIX\+'\.audio',2\)/);
 assert.match(ui,/cloudRestoreJournal/);
 assert.match(store,/sound\.add\(\{id:row\.id/);
 assert.match(store,/journal\.add\(\{owner,scope,archive,voices:voiceMeta/);
 assert.match(store,/async function verifyJournal/);
 assert.match(store,/async function clearJournal/);
 assert.match(ui,/restoreCloudTextFromJournal/);
 assert.match(ui,/if\(raw!==wanted&&!blankRestoreField\(raw,type\)\)/);
 assert.match(ui,/恢复日志会保留供重试/);
 assert.match(ui,/putAudioIfAbsent/);
});
test('cloud remains manual and disabled by server default; no automatic device upload',()=>{
 const ui=read('pasture-preview/my-grass-v1.js');
 const remote=read('pasture-preview/my-grass-cloud-r2-remote-v1.js');
 assert.match(remote,/endpoint='\/api\/my-grass-cloud'/);
 assert.match(remote,/credentials:'omit'/);
 assert.ok(ui.indexOf("case 'restore-cloud':await restoreFromPrivateCloud()")>0);
 assert.doesNotMatch(ui,/window\.addEventListener\('load'.*restoreFromPrivateCloud/);
 assert.doesNotMatch(ui,/document\.addEventListener\('DOMContentLoaded'.*restoreFromPrivateCloud/);
 const cloud=read('pasture-preview/my-grass-cloud-legacy-restore-v1.js');
 assert.doesNotMatch(cloud,/localStorage|indexedDB\.open|window\.location|window\.fetch/);
});
