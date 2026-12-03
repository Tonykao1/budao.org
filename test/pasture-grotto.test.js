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
  assert.ok(read(p).includes('/pasture-grotto.js?v=phase5-treasures1'));
  assert.ok(read(p).includes('/pasture-grotto.css?v=phase5-treasures1'));
 }
});

test('Charter v1: transparent Christian origin, voluntary reading, no sensitive inputs or new requests',()=>{
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 assert.ok(js.indexOf('来自基督信仰的生命寄语 · 自由阅读')<js.indexOf('data-grotto-chest'));
 assert.ok(js.includes('你的价值，不由成绩、别人的评价，或一次失败来决定。'));
 assert.ok(js.includes('以赛亚书 43:4（节选） · 神向以色列表达珍爱的话语'));
 assert.ok(js.includes('本次珍宝可反复阅读'));
 assert.ok(js.includes('合上古卷'));
 assert.equal((js.match(/fetch\(/g)||[]).length,1);
 assert.ok(!/<textarea|<form/.test(js)); assert.equal((js.match(/<input\b/g)||[]).length,2);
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
 assert.ok(js.includes('refreshTreasure();hideLive();treasure.hidden=false;hideGift();treasure.scrollTop=0;'));
 assert.equal((js.match(/localStorage\.setItem\(/g)||[]).length,2);
 assert.equal((js.match(/fetch\(/g)||[]).length,1);
 assert.ok(!js.slice(js.indexOf('function nextLiveInvitation'),js.indexOf('function chestRect')).includes('Math.random'));
 assert.ok(js.includes("treasureLeave.addEventListener('click',close)"));
 assert.ok(css.includes('.grotto-live-ritual:focus-visible'));
 assert.ok(css.includes('conic-gradient(from 20deg'));
 assert.ok(css.includes('margin:0 auto 18px'));
 assert.ok(css.includes('.grotto-live-body[hidden]{display:none}'));
 assert.ok(css.includes('.grotto-live-reveal{animation:none}'));
});

test('Phase 03: one treasure for the entire cave visit; changes only on successful re-entry',()=>{
 let state=null;
 const titles=[];
 for(let i=0;i<8;i++){
  state=api.nextVisit(state,'2026-12-03T10:00:00Z');
  const first=api.invitationForVisit(state.grottoVisitCount);
  for(let click=0;click<12;click++)assert.deepEqual(api.invitationForVisit(state.grottoVisitCount),first);
  titles.push(first.title);
 }
 assert.equal(new Set(titles.slice(0,7)).size,7);
 assert.equal(titles[7],titles[0]);
 for(const invalid of [null,0,-1,NaN,1.5,Infinity])assert.equal(api.invitationForVisit(invalid).index,0);
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 const reveal=js.slice(js.indexOf('function revealLive()'),js.indexOf('let busy=false'));
 assert.ok(reveal.includes('!liveForVisit||!liveInvitation.hidden'));
 assert.ok(reveal.includes('const invitation=liveForVisit;'));
 assert.ok(!reveal.includes('nextLiveInvitation('));
 assert.ok(!reveal.includes('invitationForVisit('));
 assert.equal((js.match(/currentTreasure=treasureForVisit\(state\.grottoVisitCount\)/g)||[]).length,1);
 assert.ok(js.includes('const state=visit();currentTreasure=treasureForVisit(state.grottoVisitCount);liveForVisit=currentTreasure.live'));
 assert.ok(js.includes('controller=null;liveForVisit=null;openedForVisit=false;stopAudio()'));
 assert.ok(js.includes('id="grotto-prism"'));
 assert.ok(js.includes('id="grotto-jewel-halo"'));
 assert.ok(css.includes('filter:drop-shadow(0 0 9px #fff2a0)'));
 assert.ok(css.includes('filter:blur(12px)'));
});

test('Phase 04: public gift text is fixed, contextual and contains no resident or recipient details',()=>{
 const text=api.giftText();
 for(const phrase of ['生命的宝贵','你的生命何等宝贵。','不由成绩、别人的评价，','Because you are precious in my eyes.','以赛亚书 43:4（节选）','步道 budao.org 敬呈一笺生命寄语'])assert.ok(text.includes(phrase));
 assert.equal(api.giftText(),text);assert.ok(!text.includes('神向以色列表达珍爱的话语'));
 assert.ok(!/https?:\/\/|@/.test(text));
});
test('Phase 04: the same local portrait canvas includes every line and requires no network',()=>{
 const calls=[];const gradient={addColorStop(){}};
 const ctx={createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},closePath(){},fill(){},arc(){},save(){},restore(){},fillText(text,x,y,max){calls.push({text,x,y,max});}};
 const canvas={getContext(type){assert.equal(type,'2d');return ctx}};
 assert.equal(api.drawGiftCard(canvas),true);
 assert.equal(canvas.width,900);assert.equal(canvas.height,1200);
 for(const line of api.giftText().split('\n').filter(Boolean))assert.ok(calls.some(c=>c.text===line));
 assert.ok(calls.every(c=>c.x===450&&c.y>0&&c.y<1200&&c.max<=808));
 assert.equal(api.drawGiftCard({getContext:()=>null}),false);
});
test('Phase 04: voluntary local PNG and copy, fallback, cleanup and no new tracking',()=>{
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 for(const part of ['送出这份珍宝','保存珍宝卡','复制寄语','不需要对方注册','giftCanvas.toDataURL(\'image/png\')','navigator.clipboard.writeText(giftText(giftNames(),currentTreasure))','giftTextNode.closest(\'details\').open=true','自动复制不可用','giftPanel.hidden=true','giftEpoch++','treasure.hidden=true;hideLive();hideGift()'])assert.ok(js.includes(part));
 assert.equal((js.match(/localStorage\.setItem\(/g)||[]).length,2);
 assert.equal((js.match(/fetch\(/g)||[]).length,1);
 assert.ok(!/<textarea|<form/.test(js)); assert.equal((js.match(/<input\b/g)||[]).length,2);
 assert.ok(css.includes('.grotto-give [hidden]{display:none!important}'));
 assert.ok(css.includes('aspect-ratio:3/4'));
});

test('Phase 04: optional dedication supports all four combinations without blank labels',()=>{
 const empty=api.giftText();assert.equal(api.giftText({from:' ',to:''}),empty);
 assert.ok(!empty.includes('谨赠')&&!empty.includes('而留'));
 const from=api.giftText({from:'同行者'});assert.ok(from.includes('同行者谨赠'));assert.ok(!from.includes('而留'));
 const to=api.giftText({to:'朋友'});assert.ok(to.includes('为朋友而留'));assert.ok(!to.includes('谨赠'));
 const both=api.giftText({from:'同行者',to:'朋友'});assert.ok(both.includes('为朋友而留\n同行者谨赠'));assert.ok(both.endsWith('步道 budao.org 敬呈一笺生命寄语'));
 assert.equal(api.giftName('  A   B  '),'A B');assert.equal(Array.from(api.giftName('山'.repeat(50))).length,32);
 assert.equal(api.giftName('A\nB'),'A B');assert.equal(api.giftName(null),'');
 assert.equal(api.giftName('A\u202eB'),'A B');
});
test('Phase 04: personalized image matches text and no names retained when closed',()=>{
 const calls=[];const g={addColorStop(){}};
 const ctx={createLinearGradient:()=>g,createRadialGradient:()=>g,fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},closePath(){},fill(){},arc(){},save(){},restore(){},fillText(text,x,y,max){calls.push({text,x,y,max});}};
 const canvas={getContext:()=>ctx};
 for(const names of [{},{from:'A'},{to:'B'},{from:'A',to:'B'}]){
  calls.length=0;assert.equal(api.drawGiftCard(canvas,names),true);
  assert.deepEqual(calls.filter(x=>x.text.endsWith('而留')||x.text.endsWith('谨赠')).map(x=>x.text),api.giftDedication(names));
  assert.ok(calls.every(x=>x.max<=808));
 }
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 assert.ok(js.includes("giftFrom.addEventListener('input',refreshGift)"));assert.ok(js.includes("giftTo.addEventListener('input',refreshGift)"));
 assert.ok(js.includes("giftFrom.value='';giftTo.value='';"));assert.ok(js.includes('giftCanvas.width=900;giftReady=false;'));
 assert.ok(js.includes('giftCanvas.setAttribute(\'aria-label\',text)'));
 assert.ok(js.includes('drawGiftCard(giftCanvas,names,currentTreasure)'));
 assert.ok(js.includes('姓名仅在当前页面用于制卡'));
 assert.equal((js.match(/autocomplete="off"/g)||[]).length,2);
 assert.ok(css.includes('.grotto-gift-line input'));
});

test('Phase 04: quiet inscription editor and unified antique-gold serif typography',()=>{
 const js=read('pasture-grotto.js'),css=read('pasture-grotto.css');
 const section=js.slice(js.indexOf('<section class="grotto-give">'),js.indexOf('<p class="grotto-treasure-note"'));
 assert.ok(!section.includes('赠予人 · FROM')&&!section.includes('收礼人 · TO'));
 assert.ok(section.includes('题写此卡')&&section.includes('题写完毕'));
 assert.ok(section.includes('data-grotto-gift-dedication hidden'));
 assert.ok(section.indexOf('<canvas')<section.indexOf('data-grotto-gift-inscribe'));
 assert.ok(js.includes('giftEditor.hidden=!open'));
 assert.ok(js.includes('giftInscription.hidden=open'));
 assert.ok(js.includes("giftInscriptionDone.addEventListener('click',()=>setGiftEditor(false,true))"));
 assert.ok(js.includes("giftStatus.textContent='';setGiftEditor(false);"));
 assert.ok(js.includes("line(s,y,20,'#c2b48e',serif,'400',680)"));
 assert.ok(js.includes("line(GIFT.attribution,1083,22,'#d8cba5',serif)"));
 assert.ok(css.includes('border-bottom:1px solid #a99b75;border-radius:0;background:transparent'));
 assert.ok(css.includes('font:inherit;text-align:center'));
 const text=api.giftText({from:'青山',to:'故友'});
 assert.ok(text.includes('为故友而留\n青山谨赠'));
 assert.ok(text.endsWith('步道 budao.org 敬呈一笺生命寄语'));
});

test('Phase 04: miniature inscription preserves the visual hierarchy and bottom whitespace',()=>{
 const calls=[];const g={addColorStop(){}};
 const ctx={letterSpacing:'0px',createLinearGradient:()=>g,createRadialGradient:()=>g,fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},closePath(){},fill(){},arc(){},save(){this.savedSpacing=this.letterSpacing},restore(){this.letterSpacing=this.savedSpacing},fillText(text,x,y,max){calls.push({text,x,y,max,font:this.font,color:this.fillStyle,spacing:this.letterSpacing});}};
 const canvas={getContext:()=>ctx};
 for(const names of [{},{from:'青山'},{to:'故友'},{from:'青山',to:'故友'},{from:'山'.repeat(32),to:'水'.repeat(32)}]){
  calls.length=0;assert.equal(api.drawGiftCard(canvas,names),true);
  const title=calls.find(x=>x.text==='生命的宝贵'),ref=calls.find(x=>x.text==='以赛亚书 43:4（节选）'),foot=calls.find(x=>x.text==='步道 budao.org 敬呈一笺生命寄语');
  const inscription=calls.filter(x=>x.text.endsWith('而留')||x.text.endsWith('谨赠'));
  assert.equal(inscription.length,api.giftDedication(names).length);
  assert.equal(foot.y,1083);assert.equal(ref.y,923);assert.equal(foot.spacing,'0px');
  for(const row of inscription){assert.ok(row.font.includes('20px'));assert.ok(row.font.includes('Songti SC'));assert.ok(title.font.includes('Songti SC'));assert.ok(ref.font.includes('Songti SC'));assert.equal(row.color,'#c2b48e');assert.equal(row.spacing,'1.2px');assert.ok(row.y>ref.y+45&&row.y<foot.y-50);assert.ok(row.max<=680);}
  if(inscription.length===2)assert.equal(inscription[1].y-inscription[0].y,32);
 }
});

test('Phase 05: seven complete equal-weight treasures, stable within the same visit',()=>{
 const ids=[],titles=[],refs=[];
 for(let n=1;n<=7;n++){
  const record=api.treasureForVisit(n);
  ids.push(record.id);titles.push(record.gift.title);refs.push(record.gift.reference);
  assert.ok(Object.isFrozen(record)&&Object.isFrozen(record.gift)&&Object.isFrozen(record.gift.lines));
  assert.equal(record.opening.length,3);assert.equal(record.opening[2],record.gift.main);assert.equal(record.gift.lines.length,3);
  assert.ok(record.reflection&&record.context&&record.invitation&&record.live.title&&record.live.body);
  assert.equal(record.live.title,api.invitationForVisit(n).title);
  for(let i=0;i<8;i++)assert.equal(api.treasureForVisit(n),record);
  assert.equal(api.treasureForVisit(n+7),record);
 }
 assert.deepEqual(ids,['001','002','003','004','005','006','007']);assert.equal(new Set(titles).size,7);assert.equal(new Set(refs).size,7);
 for(const bad of [0,-1,NaN,null,Infinity,1.5])assert.equal(api.treasureForVisit(bad).id,'001');
});
test('Phase 05: every gift uses its own title, message, verse, number and tiny optional inscription',()=>{
 const calls=[];const g={addColorStop(){}};
 const ctx={createLinearGradient:()=>g,createRadialGradient:()=>g,fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},closePath(){},fill(){},arc(){},save(){},restore(){},fillText(text,x,y,max){calls.push({text,x,y,max,font:this.font});}};
 const canvas={getContext:()=>ctx};
 for(let n=1;n<=7;n++){
  const r=api.treasureForVisit(n);
  for(const names of [{},{from:'青山'},{to:'故友'},{from:'青山',to:'故友'}]){
   calls.length=0;assert.equal(api.drawGiftCard(canvas,names,r),true);
   const text=api.giftText(names,r);
   assert.ok(text.startsWith(r.gift.title));assert.ok(text.includes(r.gift.verse));assert.ok(text.includes(r.gift.reference));
   assert.ok(!text.includes(r.context));
   for(const line of text.split('\n').filter(Boolean))assert.ok(calls.some(c=>c.text===line));
   assert.ok(calls[0].text.endsWith(r.id.split('').join(' ')));
   for(const row of calls.filter(x=>x.text.endsWith('而留')||x.text.endsWith('谨赠')))assert.ok(row.font.includes('20px'));
   assert.ok(calls.every(c=>c.x===450&&c.y>0&&c.y<1200&&c.max<=808));
  }
 }
});
test('Phase 05: the visit record drives all three surfaces, legacy first discovery is preserved',()=>{
 const js=read('pasture-grotto.js');
 for(const part of ['currentTreasure=treasureForVisit(state.grottoVisitCount)','liveForVisit=currentTreasure.live','renderTreasure(currentTreasure)','treasureHeading.textContent=record.gift.title','treasureVerse.textContent=record.gift.verse','treasureSource.textContent=record.gift.reference','giftText(names,currentTreasure)','drawGiftCard(giftCanvas,names,currentTreasure)','giftText(giftNames(),currentTreasure)','a.download=\'BUDAO-treasure-\'+currentTreasure.id+\'.png\'','if(currentTreasure.id===\'001\'&&!readTreasure())','openedForVisit=true','const found=openedForVisit','openedForVisit=false'])assert.ok(js.includes(part));
 const reveal=js.slice(js.indexOf('function revealTreasure()'),js.indexOf('const key=KEY'));
 assert.ok(!reveal.includes('treasureForVisit('));assert.ok(!reveal.includes('visit()'));
 assert.equal((js.match(/localStorage\.setItem\(/g)||[]).length,2);
 assert.equal((js.match(/fetch\(/g)||[]).length,1);
});
