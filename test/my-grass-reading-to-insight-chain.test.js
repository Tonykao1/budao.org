'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../pasture-preview/my-grass-core.js');
const B=require('../pasture-preview/my-grass-bible-v04.js');
const src=fs.readFileSync(path.join(__dirname,'..','pasture-preview/my-grass-v1.js'),'utf8');
const zone=fs.readFileSync(path.join(__dirname,'..','pasture-preview/function-zone.html'),'utf8');
const reader=fs.readFileSync(path.join(__dirname,'..','pasture-preview/my-grass-reading-v1.js'),'utf8');
const scope='pasture-resident-11111111-2222-3333-4444-555555555555';
function completed(mode='spoken',translation='圣经和合本（神版）'){
 const p={book:'约',chapter:3,verse:16,verseId:'JHN.3.16',translation};
 const start=C.startReadingJourney(p,'2026-11-29T09:00:00Z');
 const advanced=C.advanceReadingJourney(start,{...p,verse:17,verseId:'JHN.3.17'},5000);
 return C.completeReadingJourney(advanced,11000,'2026-11-29T09:00:11Z',
  {audioId:scope+':entry-1:original-voice',mimeType:'audio/webm',size:2048,durationSeconds:11,mode});
}
function harness(options={}){
 const journey=options.journey||completed(),memory=new Map(),events=[];
 const initial={id:'entry-1',
  scripture:{reference:'约 3:16–17',text:'stale prior passage',source:'unknown',
   translation:journey.translation,verifiedAgainstRecording:false},
  reading:{audioId:journey.audio.audioId,mimeType:journey.audio.mimeType,size:journey.audio.size,durationSeconds:11},
  readingJourney:journey,reflection:'',insightDraft:{heardText:'',todayText:''},
  insightRecord:null,lightDraft:{}};
 const fullScript=src.slice(src.indexOf('function persistentKeys(){'),src.indexOf('function insertArchiveText(){'));
 const finalize=src.slice(src.indexOf('function finalizeInsight(){'),src.indexOf('function pulseLight(type){'));
 assert.ok(fullScript.length>7000&&finalize.length>450);
 const mockedB={...B,loadChapter:options.loadChapter|| (async()=>({
  verses:[{verse:16,text:'神爱世人'},{verse:17,text:'神差遣自己的儿子'}]
 }))};
 const context={C,B:mockedB,scope,initial,Memory:memory,events,Blob,canSave:true,hasAudio:options.hasAudio!==false};
 const code=[
 "(function(ctx){",
 "'use strict';",
 "const C=ctx.C,B=ctx.B, PREFIX=C.STORAGE_PREFIX,iso=()=>'2026-11-29T09:10:00Z',randomId=()=>('insight-'+(ctx.events.length+1));",
 "let scope=ctx.scope,key=PREFIX+'.'+scope,draft=structuredClone(ctx.initial),entries=[],micros=[],editingSavedId=null;",
 "let recorder=null,audioPending=false,journeyPhase='completed',lightGraph={relations:[],events:[]},",
 "focusLight=null,focusRelationId=null,tab='reading',archiveOpen=false,notice='',publicationBusy=false;",
 "const residentAccess=()=>true,residentScope=()=>ctx.scope;",
 "function getStored(k){return ctx.Memory.get(k)||null}",
 "function setStored(k,v){if(!ctx.canSave)throw Error('quota_rejected');ctx.Memory.set(k,v)}",
 "function getJson(k,fallback){try{return JSON.parse(getStored(k)||'null')??fallback}catch(_){return fallback}}",
 "function writeJson(k,v){setStored(k,JSON.stringify(v))}",
 "const datetime=v=>v,clearPlayer=()=>{},closeBibleNav=()=>{};",
 "const document={getElementById:()=>({textContent:''})};",
 "const tell=v=>{notice=String(v);ctx.events.push({notice})};",
 "const render=()=>{ctx.events.push({render:true})};",
 "const insightText=()=>draft.insightDraft||{heardText:'',todayText:''};",
 "const getAudio=async id=>ctx.hasAudio&&id===draft?.reading?.audioId?new Blob(['private-original']):null;",
 fullScript,finalize,
 "return {",
 "align:()=>alignRecordedPassage(draft.readingJourney),save:()=>saveEntry(),retry:()=>retryReadingArchive(),",
 "enter:()=>enterReflection(),finalize:()=>finalizeInsight(),",
 "setReflection:(heardText,todayText)=>{draft.insightDraft={heardText,todayText};writeJson(persistentKeys().draft,draft)},",
 "state:()=>({scope,key,tab,notice,draft,entries,archived:archivedReadingReady()}),",
 "reload:()=>{scope='';key='';draft=null;entries=[];tab='reading';return loadForIdentity()},",
 "store:()=>ctx.Memory,toggleSaving:value=>{ctx.canSave=value},toggleAudio:value=>{ctx.hasAudio=value}",
 "};",
 "})(ctx)"
 ].join('\n');
 const actions=vm.runInNewContext(code,{ctx:context,structuredClone,Blob,Date,Math,JSON,console},{timeout:3000});
 return {actions,context};
}
test('functional zone loads actual interactive verse/Journey reader after core, before resident gate',()=>{
 const position=(str)=>zone.indexOf(str);
 assert.ok(position('my-grass-v1.js')>0);
 assert.ok(position('my-grass-reading-v1.js')>position('my-grass-v1.js'));
 assert.ok(position('pasture-resident-gate.js')>position('my-grass-reading-v1.js'));
 for(const event of ['mygrass:journey-start-request','mygrass:journey-end-request','mygrass:journey-state'])
  assert.ok(reader.includes(event));
 assert.match(src,/await alignRecordedPassage\(journey\)/);
});
test('actual Scripture source → real audio archive → 领受 → center 领 → re-open one same ID',async()=>{
 const {actions:a}=harness();
 assert.equal(a.state().archived,false);
 await a.enter();assert.equal(a.state().tab,'reading');
 assert.match(a.state().notice,/尚未完成可靠的古卷归档/);
 await a.align();
 assert.equal(a.state().draft.scripture.text,'神爱世人\n神差遣自己的儿子');
 assert.deepEqual([...a.state().draft.scripture.verseIds],['JHN.3.16','JHN.3.17']);
 const saved=a.save();assert.equal(saved.id,'entry-1');assert.equal(a.state().archived,true);
 await a.enter();assert.equal(a.state().tab,'reflection');
 a.setReflection('这段经文里我听见了爱','今天我要在真实关系里关怀别人');
 a.finalize();
 const state=a.state();
 assert.equal(state.entries.length,1);
 assert.equal(state.entries[0].insightRecord.reading_record_id,state.draft.reading.audioId);
 assert.equal(state.draft.reflection,'这段经文里我听见了爱\n今天我要在真实关系里关怀别人');
 assert.equal(state.entries[0].readingJourney.status,'completed');
 assert.equal(a.reload(),true);
 assert.equal(a.state().draft.insightDraft.heardText,'这段经文里我听见了爱');
 assert.equal(a.state().entries.length,1);
 assert.equal(a.state().draft.insightRecord.insight_id,state.entries[0].insightRecord.insight_id);
 assert.equal(a.state().draft.reading.audioId,state.draft.reading.audioId);
});
test('moving from reading to reflection never publishes voice or personal insights',async()=>{
 const {actions:a}=harness();await a.align();a.save();await a.enter();
 a.setReflection('感谢主','今日看见邻舍');a.finalize();
 for(const key of a.store().keys())assert.doesNotMatch(key,/publications|commons/);
 assert.equal(a.state().draft.reading.publicationConsent,undefined);
});
test('missing original audio blocks new reflection without deleting historical private archive',async()=>{
 const {actions:a}=harness({hasAudio:false});await a.align();a.save();await a.enter();
 assert.equal(a.state().tab,'reading');assert.match(a.state().notice,/原声音频已不存在/);
 assert.equal(a.state().entries.length,1);
});
test('failed archive retains current draft and retry resumes safely after storage recovers',async()=>{
 const {actions:a}=harness();await a.align();a.toggleSaving(false);
 assert.equal(a.save(),null);assert.equal(a.state().archived,false);
 await a.enter();assert.equal(a.state().tab,'reading');
 a.toggleSaving(true);await a.retry();assert.equal(a.state().archived,true);
 await a.enter();assert.equal(a.state().tab,'reflection');
});
test('ESV passage only stores reference and never a licensed translation text',async()=>{
 const journey=completed('spoken','English Standard Version (ESV)');
 const {actions:a}=harness({journey,loadChapter:async()=>{throw Error('ESV should not request CUV')}});
 await a.align();assert.equal(a.state().draft.scripture.text,'');
 assert.equal(a.state().draft.scripture.storage,'reference-only');
 assert.equal(a.save().scripture.text,'');
 await a.enter();assert.equal(a.state().tab,'reflection');
});
test('missing or different verses cannot silently become a new private archive',async()=>{
 const {actions:a}=harness({loadChapter:async()=>({verses:[{verse:16,text:'只有第十六节'}]})});
 await assert.rejects(a.align(),/经节|不存在|本章/);
 assert.equal(a.state().archived,false);
});
