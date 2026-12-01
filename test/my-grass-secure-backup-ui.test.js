'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const page=read('pasture-preview/function-zone.html');
const main=read('pasture-preview/my-grass-v1.js');
test('encrypted backup loads before My Grass and has a functional export/restore UI',()=>{
 assert.match(page,/<script src="\/pasture-preview\/my-grass-private-backup-v1\.js"><\/script>/);
 assert.ok(page.indexOf('my-grass-private-backup-v1.js')<page.indexOf('my-grass-v1.js'));
 assert.match(main,/data-action="backup-secure"/);
 assert.match(main,/data-action="restore-secure"/);
 assert.match(main,/data-grass-backup-file/);
 assert.match(main,/async function secureExportBackup\(\)/);
 assert.match(main,/async function secureRestoreBackup\(file\)/);
 assert.match(main,/case 'backup-secure':await secureExportBackup\(\)/);
 assert.match(main,/case 'restore-secure':selectSecureRestore\(\)/);
 assert.doesNotThrow(()=>new Function(main));
});
test('backup refuses unfinished recording, unavailable original audio or changed owner',()=>{
 assert.match(main,/if\(audioPending\|\|\['arming','recording','paused','finalizing'\]\.includes\(journeyPhase\)\)/);
 assert.match(main,/缺少某段原声；不能生成不完整备份/);
 assert.match(main,/scope!==originalScope\|\|scope!==residentScope\(\)/);
 assert.match(main,/await Backup\.seal\(\{scope:originalScope,archive,recordings,passphrase:first\}\)/);
});
test('restore is non-overwriting, first verifies all audio then rolls back partial writes',()=>{
 assert.match(main,/function backupIsEmpty\(\)/);
 assert.match(main,/if\(!backupIsEmpty\(\)\)/);
 assert.match(main,/Backup\.open\(\{envelope,passphrase,expectedScope:owner\}\)/);
 assert.match(main,/if\(await getAudio\(audio\.id\)\)throw Error\('本机已存在同一原声，拒绝覆盖'\)/);
 assert.match(main,/await putAudio\(row\.id,new Blob\(\[row\.bytes\]/);
 assert.match(main,/for\(const keyName of written\.reverse\(\)\)/);
 assert.match(main,/for\(const id of inserted\.reverse\(\)\)/);
 assert.match(main,/await deleteAudio\(id\)/);
});
