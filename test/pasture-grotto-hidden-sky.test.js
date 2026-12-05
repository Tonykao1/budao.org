'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../pasture-grotto-hidden-sky.js'),'utf8');
function harness(reduced=false){
 let next=0,frames=new Map(),events=new Map(),removed=false,canvasEvents=new Map(),soundEvents=new Map();
 const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>(t[k]=v,true)});
 const canvas={getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:480,height:320}),addEventListener:(name,fn,opts)=>canvasEvents.set(name,{fn,opts})};
 const sound={textContent:'',setAttribute(){},addEventListener:(name,fn,opts)=>soundEvents.set(name,{fn,opts})};
 const section={id:'',innerHTML:'',querySelector:q=>q==='#hs-scene'?canvas:sound,remove(){removed=true}};
 const document={hidden:false,createElement:name=>name==='canvas'?{getContext:()=>ctx}:section,addEventListener:(name,fn,opts)=>events.set(name,{fn,opts})};
 const window={matchMedia:()=>({matches:reduced})};
 const host={append(n){assert.equal(n,section)}};
 const module={exports:{}};
 class AbortController{constructor(){this.signal={aborted:false}}abort(){this.signal.aborted=true}}
 const requestAnimationFrame=fn=>{const id=++next;frames.set(id,fn);return id};
 const cancelAnimationFrame=id=>frames.delete(id);
 vm.runInNewContext(source,{module,document,window,requestAnimationFrame,cancelAnimationFrame,performance:{now:()=>1000},AbortController});
 const run=()=>{const [id,f]=frames.entries().next().value;frames.delete(id);f(1100)};
 return {api:module.exports,host,frames,document,events,canvasEvents,soundEvents,run,removed:()=>removed};
}
for(const reduced of [false,true])test('Phase 06: approved renderer mounts, pauses, resumes and destroys; reduced='+reduced,()=>{
 const h=harness(reduced),i=h.api.mount(h.host);
 assert.equal(h.frames.size,1);
 h.run();assert.equal(h.frames.size,1);
 h.canvasEvents.get('pointerdown').fn({clientX:240,clientY:230});h.run();assert.equal(h.frames.size,1);
 h.document.hidden=true;h.events.get('visibilitychange').fn();assert.equal(h.frames.size,0);
 h.document.hidden=false;h.events.get('visibilitychange').fn();assert.equal(h.frames.size,1);
 i.destroy();assert.equal(h.frames.size,0);assert.equal(h.removed(),true);
 assert.equal(h.events.get('visibilitychange').opts.signal.aborted,true);
 i.destroy();assert.equal(h.frames.size,0);
});
test('Phase 06: artwork is retained and no session or tracking calls are added',()=>{
 const original=fs.readFileSync(path.join(__dirname,'../docs/grotto-frozen/hidden-sky-v2-approved.html.txt'),'utf8');
 for(const name of ['function drawSky(t)','const skyColors=','const brightStars=','const shoreL=','const foreL=']){
  const i=original.indexOf(name);assert.ok(i>=0);assert.ok(source.includes(original.slice(i,original.indexOf('\n',i))));
 }
 assert.doesNotMatch(source,/\bfetch\s*\(|localStorage|sessionStorage|sendBeacon/);
});

test('Phase 06: only the resident grotto offers the scene, with escape and cleanup',()=>{
 const js=fs.readFileSync(path.join(__dirname,'../pasture-grotto.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../pasture-grotto.css'),'utf8');
 for(const page of ['tonglu.html','pasture-live.html']){
  const html=fs.readFileSync(path.join(__dirname,'..',page),'utf8');
  assert.ok(html.indexOf('/pasture-grotto-hidden-sky.js?v=phase6-hiddensky1')>=0);
  assert.ok(html.indexOf('/pasture-grotto-hidden-sky.js?v=phase6-hiddensky1')<html.indexOf('/pasture-grotto.js?v='));
 }
 assert.ok(js.includes('data-grotto-explore hidden'));
 assert.ok(js.includes('if(disposed||!dialog.open||!treasure.hidden||!registration?.hidden||activeWonder||wonderEntry.hidden)return;'));
 assert.ok(js.includes('stopAudio();wonder.hidden=false;chest.inert=true;'));
 assert.ok(js.includes('activeWonder=window.BudaoGrottoHiddenSky.mount(wonderStage)'));
 assert.ok(js.includes('if(activeWonder){closeWonder(true);return}'));
 assert.ok(js.includes('function close(){\n   closeWonder();'));
 assert.ok(js.includes("dialog.addEventListener('close',()=>{closeWonder();"));
 assert.ok(js.includes('wonderStage.replaceChildren();wonder.hidden=true;'));
 assert.ok(css.includes('.grotto-wonder[hidden]{display:none!important}'));
 assert.equal((js.match(/fetch\(/g)||[]).length,1);
 assert.equal((js.match(/localStorage\.setItem\(/g)||[]).length,2);
});
