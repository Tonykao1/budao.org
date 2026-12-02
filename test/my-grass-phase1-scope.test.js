'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const main=read('pasture-preview/my-grass-v1.js');
const core=require('../pasture-preview/my-grass-core.js');
const commons=read('api/_security/pasture-commons-handler.js');
const checklist=read('pasture-preview/my-grass-phase1-acceptance.html');
const release=read('docs/my-grass-phase1-acceptance-20261129.md');
test('first-phase only: unchanged original six, center 领, private archive',()=>{
 assert.deepEqual([...core.LIGHT_TYPES],['OUT','TIMELINE','SCRIPTURE','PRAYER','ACTION','GOSPEL']);
 assert.match(main,/const LIGHTS=Object\.freeze/);
 for(const word of ['传','忆','连','求','行','去'])assert.ok(main.includes("'"+word+"'"));
 assert.match(main,/insight\?'light-reset':'finalize-insight'/);
 assert.match(main,/C\.createInsightRecord\(draft\.readingJourney/);
 assert.match(main,/createLightBridge\(draft\.insightRecord/);
 assert.match(main,/writeJson\(persistentKeys\(\)\.graph,updated\)/);
 assert.doesNotMatch(main,/guidedLifeFlow\(|finishLifeFlow\(|lifeResponsePanel\(/);
});
test('publication is dormant in phase1, including direct event handler calls',()=>{
 assert.match(main,/const PHASE1_PRIVATE_ONLY=true;/);
 assert.match(main,/function publicationView\(\)\{\s*if\(PHASE1_PRIVATE_ONLY\)\{/);
 assert.match(main,/function insightPublicationView\(\)\{\s*if\(PHASE1_PRIVATE_ONLY\)\{/);
 assert.match(main,/async function commonsAvailable\(\)\{\s*if\(PHASE1_PRIVATE_ONLY\)throw/);
 assert.match(main,/async function publishPublicReading\(withAudio\)\{\s*if\(PHASE1_PRIVATE_ONLY\)/);
 assert.match(main,/async function publishAnonymousInsight\(\)\{\s*if\(PHASE1_PRIVATE_ONLY\)/);
 assert.match(main,/async function reconcilePublication\(\)\{\s*if\(PHASE1_PRIVATE_ONLY\)return/);
 assert.match(commons,/env\.PASTURE_COMMONS_ENABLED!=='true'/);
 assert.match(main,/function buildingFeatureButton\(name,reason=/);
 assert.match(main,/class="gs-building-feature" disabled aria-disabled="true"/);
 assert.match(main,/data-building-feature/);
 assert.match(main,/function privateRecoveryPlaceholders\(\)/);
});
test('honest acceptance boundary: private master lives locally, and cross-device is a blocker',()=>{
 assert.match(main,/db\.transaction\('recordings','readwrite'\)/);
 assert.match(main,/db\.transaction\('recordings','readonly'\)/);
 assert.match(main,/window\.localStorage/);
 assert.match(main,/尚未提供跨设备云端备份/);
 assert.match(release,/P1-10[\s\S]*跨设备/);
 assert.match(release,/暂不允许正式上线/);
});
test('self-contained acceptance page is zero-upload and has 16 manual tests',()=>{
 assert.equal((checklist.match(/\['(?:0[1-9]|1[0-6])',/g)||[]).length,16);
 assert.match(checklist,/不会读取、上传或保存/);
 assert.match(checklist,/打开我的牧草 Preview/);
 assert.doesNotMatch(checklist,/\bfetch\(|\bXMLHttpRequest\b|\blocalStorage\b|sessionStorage\b/);
 assert.match(checklist,/跨设备同步（已知阻断）/);
 const script=checklist.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
 assert.ok(script,'the reviewer checklist must contain its local interaction script');
 assert.doesNotThrow(()=>new Function(script),'manual QA page script must be valid JavaScript');
});

test('release candidate omits grey reviewer guidance, but preserves storage risk and disabled future controls',()=>{
 assert.doesNotMatch(main,/两种方式都必须完成麦克风录音；默录不要求有声朗读。/);
 assert.doesNotMatch(main,/本阶段只保存私人古卷；以下入口保留供审看/);
 assert.doesNotMatch(main,/现在的领受、六维与一粒牧草仍是本人私藏。以下功能暂不开放/);
 assert.doesNotMatch(main,/第一阶段私人古卷 · 目前仅本机保存/);
 assert.match(main,/class="gs-local-only" role="status"/);
 assert.match(main,/仅存本机 · 请备份/);
 assert.match(main,/尚未提供跨设备云端备份/);
 assert.match(main,/class="gs-building-feature" disabled aria-disabled="true"/);
 assert.match(main,/效果仅用于试听；分享时才生成处理后的音频/);
});
