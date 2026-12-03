const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const api=require('../pasture-grotto.js');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('landscape waterfall and rotation use actual v20 coordinates',()=>{
 const r=api.entranceRect(1440,900);
 assert.equal(r.left+r.width/2,1080);
 assert.equal(r.top+r.height/2,435);
 const rotated=api.entranceRect(844,390);
 assert.equal(rotated.left+rotated.width/2,633);
 assert.equal(api.entranceRect(0,900),null);
});
test('portrait uses the renderer height, river source and 44px minimum',()=>{
 for(const [w,h] of [[390,844],[375,667],[768,1024],[430,932]]){
  const r=api.entranceRect(w,h),H=Math.max(430,Math.round(300*h/w));
  assert.ok(Math.abs(r.left+r.width/2-w*.75)<.001);
  assert.ok(Math.abs(r.top+r.height/2-(Math.round(H*.405)-10)/H*h)<.001);
  assert.ok(r.width>=44&&r.height>=44);
 }
});
test('only the same verified resident with a sheep is eligible',()=>{
 assert.equal(api.eligible(null,'a'),false);
 assert.equal(api.eligible({id:'a'},'a'),false);
 assert.equal(api.eligible({id:'b',sheep:{}},'a'),false);
 assert.equal(api.eligible({id:'a',sheep:{}},'a'),true);
});
test('first and repeated visit are separate; no stored email or personal story',()=>{
 const now='2026-12-03T01:00:00Z',later='2026-12-03T02:00:00Z';
 const first=api.nextVisit(null,now),second=api.nextVisit(first,later);
 assert.deepEqual(first,{hasDiscoveredWaterfallEntrance:true,hasEnteredHiddenGrotto:true,firstEnteredAt:now,grottoVisitCount:1,lastEnteredAt:now});
 assert.equal(second.firstEnteredAt,now);assert.equal(second.lastEnteredAt,later);
 assert.equal(second.grottoVisitCount,2);
 assert.equal(api.nextVisit({grottoVisitCount:-1},later).grottoVisitCount,1);
});
test('both pasture entry pages load grotto before the resident app; no guest mount',()=>{
 for(const p of ['tonglu.html','pasture-live.html']){
  const h=read(p);
  assert.ok(h.includes('/pasture-grotto.css?v=phase1'));
  assert.ok(h.indexOf('/pasture-grotto.js?v=phase1')>=0);
  assert.ok(h.indexOf('/pasture-grotto.js?v=phase1')<h.indexOf('/pasture-live.js?v=20261203grotto1'));
 }
 assert.match(read('pasture-live.js'),/function applyResident[^\n]*BudaoPastureGrotto\?\.mount\(resident\)/);
 const js=read('pasture-grotto.js');
 assert.match(js,/fetch\('\/api\/pasture-auth'/);
 assert.match(js,/dialog\.showModal\(\)/);
 assert.match(js,/dialog\.addEventListener\('cancel'/);
 assert.match(read('pasture-grotto.css'),/prefers-reduced-motion:reduce/);
 assert.ok(read('pasture-grotto-chamber.svg').startsWith('<svg'));
});
