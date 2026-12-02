'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('../pasture-preview/my-grass-core.js');
const main=fs.readFileSync(path.join(__dirname,'..','pasture-preview/my-grass-v1.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','pasture-preview/my-grass-immersive-v04.css'),'utf8');
const when='2026-11-29T09:00:00.000Z';
const p={book:'约',chapter:3,verse:16,verseId:'JHN.3.16',translation:'圣经和合本（神版）'};
function insightFor(id='insight-one'){
 const journey=C.completeReadingJourney(C.startReadingJourney(p,when),12000,'2026-11-29T09:00:12.000Z',
  {audioId:'local-audio',mimeType:'audio/webm',size:8000,durationSeconds:12,mode:'spoken'});
 return C.createInsightRecord(journey,{heardText:'神的爱',todayText:'今天回应'},id,when);
}
function harness(savedGraph=null){
 const insight=insightFor(),memory=new Map(),events=[];
 const ctx={
  C,Date,Math,JSON,insight,events,
  graph:savedGraph||{relations:[],events:[],bridges:[]},
  draft:{id:'entry',insightRecord:insight,lightDraft:{}},
  randomId:(()=>{let n=0;return()=>('uuid-'+(++n))})(),iso:()=>when,datetime:()=>when,
  escape:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
  root:{querySelector:()=>null,querySelectorAll:()=>[]},
  writeJson:(key,value)=>{memory.set(key,structuredClone(value))},
  persistentKeys:()=>({graph:'personal-graph'}),
  persistDraft:()=>{events.push({draftSaved:true})},render:()=>{events.push({render:true})},
  tell:message=>{events.push({notice:String(message)})},
  archivedReadingReady:()=>true,saveEntry:()=>({id:'entry'}),
  journeyPhase:'completed'
 };
 const start=main.indexOf('const LIGHTS=Object.freeze(['),end=main.indexOf('function stageReflection(){',start);
 assert.ok(start>0&&end>start);
 const source=main.slice(start,end);
 const code=[
  '(function(ctx){',
  'const C=ctx.C,root=ctx.root,randomId=ctx.randomId,iso=ctx.iso,datetime=ctx.datetime,escape=ctx.escape;',
  'const writeJson=ctx.writeJson,persistentKeys=ctx.persistentKeys,persistDraft=ctx.persistDraft,render=ctx.render,tell=ctx.tell;',
  'let draft=ctx.draft,lightGraph=ctx.graph,focusLight=null,focusRelationId=null,journeyPhase="completed";',
  'const archivedReadingReady=ctx.archivedReadingReady,saveEntry=ctx.saveEntry;',
  source,
  'return {types:LIGHTS.map(l=>l[0]),',
  ' focus:type=>{focusLight=type},write:(type,s)=>{draft.lightDraft[type]=s},',
  'add:addLightRelation,bridge:addLightBridge,follow:followLightBridge,reply:addInboundEvent,',
  'graph:()=>lightGraph,focusType:()=>focusLight,markup:lightField,insight:()=>draft.insightRecord,notes:()=>draft.lightDraft,',
  ' notices:()=>ctx.events.filter(e=>e.notice).map(e=>e.notice)};',
  '})(ctx)'
 ].join('\n');
 const out=vm.runInNewContext(code,{ctx,Date,Math,JSON,setTimeout:()=>{},console},{timeout:3000});
 return {flow:out,memory,ctx};
}
test('restores original six rays at the exact moment 领 exists; no extra completion gate',()=>{
 const h=harness();
 assert.deepEqual([...h.flow.types],['OUT','TIMELINE','SCRIPTURE','PRAYER','ACTION','GOSPEL']);
 const markup=h.flow.markup();
 assert.equal((markup.match(/data-action="light-focus"/g)||[]).length,6);
 assert.match(markup,/data-action="light-reset"/);
 assert.match(main,/中心「领」已形成，六个关系方向现在可以自由展开/);
 assert.doesNotMatch(main,/function lifeFlowProgress|guidedLifeFlow|lifeResponsePanel|finishLifeFlow|case 'finish-life-flow'/);
 assert.doesNotMatch(css,/\.gs-life-flow/);
});
test('six existing directions each record a private, independently durable link to one center',()=>{
 const h=harness();
 for(const [i,type] of h.flow.types.entries()){
  h.flow.focus(type);h.flow.write(type,'关系-'+i);h.flow.add();
 }
 const graph=h.flow.graph();
 assert.equal(graph.relations.length,6);
 assert.equal(graph.events.length,6);
 assert.equal(graph.bridges.length,0);
 assert.equal(new Set(graph.relations.map(r=>r.light_type)).size,6);
 assert.ok(graph.relations.every(r=>r.insight_id==='insight-one'&&r.metadata.visibility==='private'));
 assert.equal(h.memory.get('personal-graph').relations.length,6);
});
test('the user can explicitly link any two existing different rays and follow either direction',()=>{
 const h=harness();
 for(const type of ['OUT','PRAYER','ACTION']){
  h.flow.focus(type);h.flow.write(type,'真实记录-'+type);h.flow.add();
 }
 const nodes=h.flow.graph().relations,by=type=>nodes.find(r=>r.light_type===type);
 h.flow.focus('OUT');h.flow.bridge(by('OUT').relation_id,by('PRAYER').relation_id);
 h.flow.focus('PRAYER');h.flow.bridge(by('PRAYER').relation_id,by('ACTION').relation_id);
 assert.equal(h.flow.graph().bridges.length,2);
 assert.ok(h.flow.graph().bridges.every(b=>b.insight_id==='insight-one'&&b.metadata.visibility==='private'));
 h.flow.focus('OUT');
 const rendered=h.flow.markup();
 assert.match(rendered,/data-action="light-follow"/);
 assert.match(rendered,/求 · 祷告/);
 h.flow.follow(by('PRAYER').relation_id);assert.equal(h.flow.focusType(),'PRAYER');
 assert.match(h.flow.markup(),/行 · 给予/);
 h.flow.follow(by('ACTION').relation_id);assert.equal(h.flow.focusType(),'ACTION');
 h.flow.follow(by('OUT').relation_id);assert.equal(h.flow.focusType(),'OUT');
 const before=h.flow.graph().bridges.length;
 h.flow.bridge(by('OUT').relation_id,by('PRAYER').relation_id);
 assert.equal(h.flow.graph().bridges.length,before,'duplicate bridge must not be stored twice');
});
test('links cannot connect a foreign original insight, or two records within the same direction',()=>{
 const mainInsight=insightFor('a'),foreignInsight=insightFor('b');
 const first=C.createLightRelation(mainInsight,'OUT','一段行动','r1',when);
 const second=C.createLightRelation(mainInsight,'OUT','另一段行动','r2',when);
 const other=C.createLightRelation(foreignInsight,'PRAYER','别人写的祷告','r3',when);
 assert.throws(()=>C.createLightBridge(mainInsight,first,other,'bridge',when),/同一份中心领受/);
 assert.throws(()=>C.createLightBridge(mainInsight,first,second,'bridge',when),/另外一个已有的关系方向/);
});
test('a received response is independent of the authored connection and marked self-reported',()=>{
 const h=harness();
 h.flow.focus('OUT');h.flow.write('OUT','我想关怀一位同伴');h.flow.add();
 const rel=h.flow.graph().relations[0];
 h.flow.notes()['reply:'+rel.relation_id]='对方回复说已经收到';
 h.flow.reply(rel.relation_id);
 assert.equal(h.flow.graph().events.length,2);
 const event=h.flow.graph().events[1];
 assert.equal(event.direction,'inbound');
 assert.equal(event.payload.self_reported,true);
 assert.equal(event.payload.verified,false);
 assert.equal(event.payload.source,'对方回复说已经收到');
 assert.equal(h.flow.graph().relations[0].to_ref,'我想关怀一位同伴');
 assert.match(h.flow.markup(),/未经对方核验/);
 assert.equal(h.flow.notes()['reply:'+rel.relation_id],undefined);
});
test('existing graph survives archive reopening with all six rays and cross-links intact',()=>{
 const h=harness();
 for(const type of ['SCRIPTURE','PRAYER']){h.flow.focus(type);h.flow.write(type,'链接-'+type);h.flow.add()}
 const from=h.flow.graph().relations[0],to=h.flow.graph().relations[1];
 h.flow.focus(from.light_type);h.flow.bridge(from.relation_id,to.relation_id);
 const recovered=harness(h.memory.get('personal-graph'));
 assert.equal(recovered.flow.graph().relations.length,2);
 assert.equal(recovered.flow.graph().bridges.length,1);
 recovered.flow.focus(from.light_type);
 assert.match(recovered.flow.markup(),/data-action="light-follow"/);
 assert.match(main,/bridges:Array\.isArray\(storedGraph\?\.bridges\)\?storedGraph\.bridges:\[\]/);
 assert.match(main,/const updated=\{\.\.\.lightGraph,events:\[\.\.\.lightGraph\.events,ev\]\}/);
});
test('previous 5-step entries survive as historical data but are not requirements',()=>{
 assert.match(main,/previous\?\.journeyClosure/);
 assert.doesNotMatch(main,/if\(next==='sharing'&&!draft\.journeyClosure/);
 assert.doesNotMatch(main,/!draft\.insightRecord\|\|!draft\.journeyClosure\|\|!focusLight/);
});
