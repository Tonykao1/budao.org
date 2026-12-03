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
  assert.ok(h.includes('/pasture-grotto.css?v='));
  assert.ok(h.indexOf('/pasture-grotto.js?v=')>=0);
  assert.ok(h.indexOf('/pasture-grotto.js?v=')<h.indexOf('/pasture-live.js?v=20261203grotto1'));
 }
 assert.match(read('pasture-live.js'),/function applyResident[^\n]*BudaoPastureGrotto\?\.mount\(resident\)/);
 const js=read('pasture-grotto.js');
 assert.match(js,/fetch\('\/api\/pasture-auth'/);
 assert.match(js,/dialog\.showModal\(\)/);
 assert.match(js,/dialog\.addEventListener\('cancel'/);
 assert.match(read('pasture-grotto.css'),/prefers-reduced-motion:reduce/);
 assert.ok(read('pasture-grotto-chamber.svg').startsWith('<svg'));
});

test('Phase 02 chest matches cover geometry and is accessible on small screens',()=>{
 for(const [w,h] of [[1440,900],[390,844],[844,390],[375,667],[768,1024]]){
  const r=api.chestRect(w,h),scale=Math.max(w/480,h/300);
  assert.equal(r.left+r.width/2,w/2);
  assert.ok(Math.abs(r.top+r.height/2-(h/2+18*scale))<.001);
  assert.ok(r.width>=44&&r.height>=44);
 }
 assert.equal(api.chestRect(0,900),null);
});
test('Treasure 001 is stable and does not reset its original discovery date',()=>{
 const now='2026-12-03T02:00:00Z',later='2026-12-04T02:00:00Z';
 const first=api.discoverTreasure(null,now);
 assert.deepEqual(first,{treasureId:'001',firstDiscoveredAt:now});
 assert.deepEqual(api.discoverTreasure(first,later),first);
 assert.equal(api.discoverTreasure({treasureId:'001',firstDiscoveredAt:'invalid'},later).firstDiscoveredAt,later);
 assert.equal(api.discoverTreasure({treasureId:'002',firstDiscoveredAt:now},later).firstDiscoveredAt,later);
});
test('Phase 02 is limited to one locally recorded gift with close and focus controls',()=>{
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 assert.ok(js.includes('TREASURE · 001'));
 assert.ok(js.includes('以赛亚书 43:4'));
 assert.match(js,/chest\.addEventListener\('click',revealTreasure\)/);
 assert.match(js,/if\(!treasure\.hidden\)hideTreasure\(true\);else close\(\)/);
 assert.match(js,/chest\.inert=true/);
 assert.match(css,/\.grotto-treasure\[hidden\]\{display:none\}/);
 assert.ok(read('pasture-grotto-chamber-open.svg').startsWith('<svg'));
 for(const p of ['tonglu.html','pasture-live.html']){
  assert.ok(read(p).includes('/pasture-grotto.js?v=phase3-ritual2'));
  assert.ok(read(p).includes('/pasture-grotto.css?v=phase3-ritual2'));
 }
});

test('Charter v1: transparent Christian origin, voluntary reading, no sensitive inputs or new requests',()=>{
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 assert.ok(js.indexOf('来自基督信仰的生命寄语 · 自由阅读')<js.indexOf('data-grotto-chest'));
 assert.ok(js.includes('你的价值，不由成绩、别人的评价，或一次失败来决定。'));
 assert.ok(js.includes('以赛亚书 43:4（节选） · 神向以色列表达珍爱的话语'));
 assert.ok(js.includes('首次发现记录仅保存在此浏览器'));
 assert.ok(js.includes('合上古卷'));
 assert.equal((js.match(/fetch\(/g)||[]).length,1);
 assert.ok(!/<input|<textarea|<form/.test(js));
 assert.ok(css.includes('margin-block:auto'));
});

test('Phase 03: seven equal-weight invitations rotate in order without immediate repeats',()=>{
 let index=-1;
 const titles=[];
 for(let i=0;i<7;i++){const item=api.nextLiveInvitation(index);assert.equal(item.index,i);assert.ok(item.title&&item.body);titles.push(item.title);index=item.index;}
 assert.equal(new Set(titles).size,7);
 assert.equal(api.nextLiveInvitation(index).title,titles[0]);
 for(const invalid of [null,-5,7,NaN,1.5])assert.equal(api.nextLiveInvitation(invalid).index,0);
});
test('Phase 03: centered rainbow ritual, direct return and freedom without tracking',()=>{
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 assert.ok(js.includes('<span>将珍宝带回生活</span>'));
 assert.ok(!js.includes('将珍宝带回生活（可选）'));
 assert.ok(js.includes('data-grotto-live hidden'));
 assert.ok(js.includes('aria-live="polite"'));
 assert.ok(js.includes('不必回来汇报'));
 assert.ok(js.includes("liveTrigger.addEventListener('click',revealLive)"));
 assert.ok(js.includes("liveDismiss.addEventListener('click',()=>hideLive(true))"));
 assert.ok(js.includes('liveTitle.textContent=invitation.title'));
 assert.ok(js.includes('refreshTreasure();hideLive();treasure.hidden=false;treasure.scrollTop=0;'));
 assert.equal((js.match(/localStorage\.setItem\(/g)||[]).length,2);
 assert.equal((js.match(/fetch\(/g)||[]).length,1);
 assert.ok(!js.slice(js.indexOf('function nextLiveInvitation'),js.indexOf('function chestRect')).includes('Math.random'));
 assert.ok(js.includes("treasureLeave.addEventListener('click',close)"));
 assert.ok(css.includes('.grotto-live-ritual:focus-visible'));
 assert.ok(css.includes('linear-gradient(115deg,#efaeaa'));
 assert.ok(css.includes('margin:0 auto 16px'));
 assert.ok(css.includes('.grotto-live-body[hidden]{display:none}'));
 assert.ok(css.includes('.grotto-live-reveal{animation:none}'));
});
