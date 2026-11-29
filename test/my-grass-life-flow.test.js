'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const main=fs.readFileSync(path.join(__dirname,'..','pasture-preview/my-grass-v1.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','pasture-preview/my-grass-immersive-v04.css'),'utf8');
const begin=main.indexOf('function lifeFlowProgress(){'),end=main.indexOf('function pulseLight(type){',begin);
assert.ok(begin>0&&end>begin,'production five-step flow functions are present');
const flow=main.slice(begin,end);
function harness({archive=true,insight=true,saves=true}={}){
 const entry={id:'private-entry',scripture:{reference:'约 3:16'},journeyClosure:null};
 const draft={id:entry.id,scripture:{reference:'约 3:16'},readingJourney:{status:'completed'},
   insightRecord:insight?{insight_id:'original-insight'}:null,
   responseDraft:{kind:'prayer',text:''},journeyClosure:null};
 const stats={saves:0,renders:0,notices:[],persisted:0,archive,entry};
 const context={
  draft,stats,Date,Math,JSON,
  archivedReadingReady:()=>stats.archive,
  getEntry:()=>stats.entry,
  saveEntry:()=>{
   stats.saves++;
   if(!saves)return null;
   stats.entry.journeyClosure=draft.journeyClosure?structuredClone(draft.journeyClosure):null;
   return stats.entry;
  },
  persistDraft:()=>{stats.persisted++},
  render:()=>{stats.renders++},
  tell:message=>{stats.notices.push(message)},
  iso:()=> '2026-11-29T12:00:00.000Z',
  escape:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
 };
 vm.runInNewContext(flow+';globalThis.Flow={progress:lifeFlowProgress,markup:guidedLifeFlow,response:lifeResponsePanel,choose:chooseLifeResponse,finish:finishLifeFlow};',context);
 return {flow:context.Flow,draft,stats};
}
test('a one-verse reading is enough to support the complete five-step private path',()=>{
 const h=harness();
 assert.deepEqual([...h.flow.progress()],[true,true,true,false,false]);
 assert.match(h.flow.markup(),/从话语到生命/);
 assert.match(h.flow.markup(),/当前第 4 步/);
 h.flow.choose('prayer');
 h.draft.responseDraft.text='主啊，请帮助我今天去爱邻舍。';
 h.flow.finish();
 assert.equal(h.stats.saves,1);
 assert.deepEqual([...h.flow.progress()],[true,true,true,true,true]);
 assert.equal(h.draft.journeyClosure.sourceInsightId,'original-insight');
 assert.equal(h.stats.entry.journeyClosure.kind,'prayer');
 assert.equal(h.stats.entry.journeyClosure.status,'private');
 assert.match(h.flow.markup(),/这一页已存档/);
 assert.match(h.flow.response(),/已存入个人古卷/);
 h.flow.finish();assert.equal(h.stats.saves,1,'cannot duplicate a private closure');
});
test('one small planned action is recorded as intention, not as proof that it has happened',()=>{
 const h=harness();
 h.flow.choose('action');
 h.draft.responseDraft.text='今天主动问候一位邻居';
 h.flow.finish();
 assert.equal(h.draft.journeyClosure.kind,'action');
 assert.equal(h.draft.journeyClosure.status,'planned');
 assert.match(h.flow.response(),/行动可以在未来才发生/);
 assert.equal(h.stats.saves,1);
});
test('a conscious quiet response can close without fabricated prayer words',()=>{
 const h=harness();h.flow.choose('quiet');h.flow.finish();
 assert.equal(h.stats.saves,1);
 assert.equal(h.stats.entry.journeyClosure.text,'');
 assert.equal(h.stats.entry.journeyClosure.kind,'quiet');
 assert.match(h.flow.response(),/安静记念/);
});
test('blank prayer or action does not count as a response, while a missing insight blocks closure',()=>{
 const h=harness();
 h.flow.finish();assert.equal(h.stats.saves,0);
 assert.match(h.stats.notices.at(-1),/写下一句真实/);
 const noInsight=harness({insight:false});
 noInsight.flow.finish();assert.equal(noInsight.stats.saves,0);
 assert.match(noInsight.stats.notices.at(-1),/先完成真实读经/);
 const missingRecording=harness({archive:false});
 missingRecording.flow.choose('quiet');missingRecording.flow.finish();
 assert.equal(missingRecording.stats.saves,0);
});
test('failed archive write does not claim journey is completed, and can retry',()=>{
 const h=harness({saves:false});
 h.flow.choose('quiet');h.flow.finish();
 assert.equal(h.draft.journeyClosure,null);
 assert.deepEqual([...h.flow.progress()],[true,true,true,false,false]);
 assert.equal(h.stats.saves,1);
});
test('on re-open, a saved private closure is bound to original recorded insight ID',()=>{
 const h=harness();h.flow.choose('prayer');
 h.draft.responseDraft.text='求主赐我忍耐';h.flow.finish();
 const persisted=structuredClone(h.stats.entry.journeyClosure);
 assert.equal(persisted.sourceInsightId,'original-insight');
 const same=harness();same.draft.journeyClosure=persisted;same.stats.entry.journeyClosure=persisted;
 assert.deepEqual([...same.flow.progress()],[true,true,true,true,true]);
 assert.equal(same.flow.response().includes('求主赐我忍耐'),true);
});
test('the guide is a noninteractive progress orientation, not a gamified spiritual score',()=>{
 const h=harness();
 const html=h.flow.markup();
 assert.match(html,/aria-current="step"/);
 assert.match(html,/<ol class="gs-life-flow-track">/);
 assert.doesNotMatch(html,/data-action|score|百分比|得分|streak/i);
 assert.match(main,/if\(draft\.journeyClosure\)next\.journeyClosure=draft\.journeyClosure/);
 assert.match(main,/journeyClosure:found\.journeyClosure\|\|null/);
 assert.match(main,/lifeResponsePanel\(\)\+lightField\(\)/);
 assert.match(main,/case 'finish-life-flow':finishLifeFlow\(\)/);
 assert.match(main,/insight&&draft\.journeyClosure\?LIGHTS\.map/);
 assert.match(main,/if\(next==='sharing'&&!draft\.journeyClosure&&!legacy\)/);
 assert.match(main,/rerecordOriginal\|\|!draft\.journeyClosure/);
 assert.match(css,/\.gs-life-flow-track/);
 assert.match(css,/\.gs-life-response/);
 assert.doesNotMatch(flow,/fetch\(|publishPublicReading\(|publishAnonymousInsight\(/);
});
test('changing response choices never silently carries prayer words into a proposed action',()=>{
 const h=harness();
 h.draft.responseDraft.text='求主帮助我';
 h.flow.choose('action');
 assert.equal(h.draft.responseDraft.kind,'action');
 assert.equal(h.draft.responseDraft.text,'');
 h.draft.responseDraft.text='试着问候邻居';
 h.flow.choose('action');
 assert.equal(h.draft.responseDraft.text,'试着问候邻居');
 h.flow.choose('quiet');
 assert.equal(h.draft.responseDraft.text,'');
});
