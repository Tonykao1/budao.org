/* BUDAO Hidden Grotto · Phases 1–5. No external media, dependencies or server writes. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.document)root.BudaoPastureGrotto=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const KEY='budao:grotto:phase1:';
 function entranceRect(width,height){
  if(!(width>0&&height>0))return null;
  const portrait=height>width*1.08;
  const w=portrait?300:480,h=portrait?Math.max(430,Math.round(300*height/width)):300;
  // Actual waterfall: v20 (x353–367,y134–156); portrait (x=.75W,y=round(.405H)-21).
  const cx=(portrait?.75:360/480)*width;
  const cy=(portrait?(Math.round(h*.405)-10)/h:145/300)*height;
  const bw=Math.max(44, (portrait?18:22)/w*width);
  const bh=Math.max(44, 30/h*height);
  return {left:cx-bw/2,top:cy-bh/2,width:bw,height:bh};
 }
 const TREASURE_KEY='budao:grotto:treasure001:';
 // Editorial library: equal-weight, ordered invitations. One per successful cave entry; no stored click history.
 const LIVE_INVITATIONS=Object.freeze([
  Object.freeze({title:'一句真诚的感谢',body:'想起一位你熟悉、信任的人。如果愿意，在合适的时候，向对方说一句真诚而具体的感谢。'}),
  Object.freeze({title:'给自己一点宽容',body:'如果今天有一件事没做好，试着用对待好朋友的语气对待自己。允许自己休息，也允许自己重新开始。'}),
  Object.freeze({title:'认真听一次',body:'在安全、熟悉的关系里，给对方一点时间，把一句话说完。不急着评价，也不急着给出答案。'}),
  Object.freeze({title:'看见一件美好的事',body:'留意今天身边的一片叶子、一束光，或一个平凡而美好的瞬间。给自己一点时间，欣赏它。'}),
  Object.freeze({title:'一件力所能及的小事',body:'如果你有余力，可以为熟悉的人分担一件小事。照顾好自己，也尊重对方是否愿意接受帮助。'}),
  Object.freeze({title:'给自己一段安静',body:'在安全的地方，放下手中的屏幕片刻。安静地休息，感受此刻，不必急着完成任何事情。'}),
  Object.freeze({title:'一句温暖的话',body:'想起身边一位熟悉、信任的人。若时机合适，告诉对方你欣赏的一件事；也把这份善意留给自己。'})
 ]);
 function nextLiveInvitation(previous=-1){
  const index=Number.isInteger(previous)&&previous>=0&&previous<LIVE_INVITATIONS.length?(previous+1)%LIVE_INVITATIONS.length:0;
  return {index,...LIVE_INVITATIONS[index]};
 }
 function invitationForVisit(visitCount){
  const index=Number.isSafeInteger(visitCount)&&visitCount>=1?(visitCount-1)%LIVE_INVITATIONS.length:0;
  return {index,...LIVE_INVITATIONS[index]};
 }
 // Phase 04. Optional local dedication only; no recipient collection, tracking or network request.
 const GIFT=Object.freeze({
  title:'生命的宝贵',
  main:'你的生命何等宝贵。',
  lines:Object.freeze(['你的价值，','不由成绩、别人的评价，','或一次失败来决定。']),
  verse:'Because you are precious in my eyes.',
  reference:'以赛亚书 43:4（节选）',
  attribution:'步道 budao.org 敬呈一笺生命寄语'
 });
 // Phase 05: seven equal-weight editorial treasures, never a rarity or collection system.
 // One record supplies the scroll, practical invitation, and the exported gift.
 function makeTreasure(id,gift,opening,reflection,context,invitation,index){
  return Object.freeze({id,gift:Object.freeze({...gift,lines:Object.freeze([...gift.lines])}),opening:Object.freeze(opening),reflection,context,invitation,live:LIVE_INVITATIONS[index]});
 }
 const TREASURES=Object.freeze([
  makeTreasure('001',GIFT,['你来到这里，寻找珍宝。','愿有一天，你也发现，','你的生命何等宝贵。'],'你的价值，不由成绩、别人的评价，或一次失败来决定。','神向以色列表达珍爱的话语','今天，愿你珍惜自己的生命，也珍惜身边每一个人。',0),
  makeTreasure('002',{...GIFT,title:'恩典的礼物',main:'恩典不是奖品。',lines:['你不必靠完美证明自己。','在失败之后，','也可以谦卑地重新开始。'],verse:'For by grace you have been saved through faith.',reference:'以弗所书 2:8（节选）'},['有些礼物，不是靠努力赢来的。','保罗谈及神在基督里的救恩。','恩典不是奖品。'],'救恩出于神的恩典，不是人的功劳。面对自己的不足，可以诚实承认，也可以重新开始。','保罗论救恩出于恩典、借着信心，而非人的行为','愿你今天少一点自我夸耀，也少一点苛责。',1),
  makeTreasure('003',{...GIFT,title:'聆听的智慧',main:'让别人的话被听见。',lines:['不必急着回答，','不必急着评断。','耐心也是一种爱。'],verse:'quick to hear, slow to speak, slow to anger',reference:'雅各书 1:19（节选）'},['有时我们急着表达自己。','雅各提醒信徒，','让别人的话被听见。'],'聆听不等于同意一切；它让我们在开口之前，先学习谦卑与节制。','雅各劝信徒快快地听、慢慢地说、慢慢地动怒','愿你在安全的关系中，为理解对方留出一点空间。',2),
  makeTreasure('004',{...GIFT,title:'受造的美好',main:'抬头，看看天地。',lines:['一片叶，一束光，','平凡的万物之中，','也有值得惊叹的美。'],verse:'The heavens declare the glory of God,',reference:'诗篇 19:1（节选）'},['也许你匆匆走过一片树林。','诗人从受造天地看见神的荣耀。','抬头，看看天地。'],'创造并不是神本身；它使人惊叹于造物主。我们可以带着感恩，珍惜这片共同生活的天地。','诗人以诸天宣扬神的荣耀开启赞歌','愿你留意一件被忽略的美好事物。',3),
  makeTreasure('005',{...GIFT,title:'爱的服事',main:'爱，可以很具体。',lines:['一件小事，一次分担，','不为赢得称赞，','只为彼此相爱。'],verse:'through love serve one another.',reference:'加拉太书 5:13（节选）'},['爱并不总需要宏大的表达。','保罗提醒信徒，','爱，可以很具体。'],'在基督里的自由不是放纵自己，而是借着爱彼此服事。帮助别人也应尊重对方的意愿和自己的界限。','保罗教导信徒以爱心彼此服事，正确使用自由','愿你在力所能及之处，自由地表达善意。',4),
  makeTreasure('006',{...GIFT,title:'安息的邀请',main:'你可以停一停。',lines:['不必把每一天填满。','劳累的时候，','愿你有安息的空间。'],verse:'I will give you rest.',reference:'马太福音 11:28（节选）'},['路很长，人有时会疲惫。','耶稣邀请劳苦担重担的人来到他面前。','你可以停一停。'],'耶稣所赐的安息与到他那里、跟随他相连，并不是保证生活再无困难。疲惫时，也可以寻求适当的休息和帮助。','耶稣邀请劳苦担重担的人到他这里来','愿你今天为安静与休息留一点时间。',5),
  makeTreasure('007',{...GIFT,title:'彼此的鼓励',main:'愿你的话使人得力。',lines:['不必用华丽的言辞，','一句真诚的鼓励，','也能陪人走一段路。'],verse:'encourage one another and build one another up',reference:'帖撒罗尼迦前书 5:11（节选）'},['一句话，可以留下很久。','保罗劝信徒在盼望中彼此建立。','愿你的话使人得力。'],'鼓励不是否认别人的痛苦，也不是承诺一切都会顺利。真实的关怀可以承认困难，同时陪伴对方。','保罗因基督里的盼望劝信徒彼此劝慰、互相建立','愿你在真实关系中说出一句诚实而温暖的话。',6)
 ]);
 function treasureForVisit(visitCount){
  const index=Number.isSafeInteger(visitCount)&&visitCount>=1?(visitCount-1)%TREASURES.length:0;
  return TREASURES[index];
 }
 function giftName(value){
  return Array.from(typeof value==='string'?value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g,' ').trim().replace(/\s+/g,' '):'').slice(0,32).join('');
 }
 function giftDedication(names={}){
  const from=giftName(names?.from),to=giftName(names?.to);
  return [to?'为'+to+'而留':'',from?from+'谨赠':''].filter(Boolean);
 }
 function giftText(names={},record=TREASURES[0]){const GIFT=record.gift,dedication=giftDedication(names);return [GIFT.title,'',GIFT.main,...GIFT.lines,'',GIFT.verse,GIFT.reference,'',...(dedication.length?[...dedication,'']:[]),GIFT.attribution].join('\n')}
 function drawGiftCard(canvas,names={},record=TREASURES[0]){
  const GIFT=record.gift;
  canvas.width=900;canvas.height=1200;
  const ctx=canvas.getContext('2d');if(!ctx)return false;
  const bg=ctx.createLinearGradient(0,0,900,1200);bg.addColorStop(0,'#142d32');bg.addColorStop(.6,'#284640');bg.addColorStop(1,'#122e34');
  ctx.fillStyle=bg;ctx.fillRect(0,0,900,1200);
  const halo=ctx.createRadialGradient(450,234,8,450,234,252);halo.addColorStop(0,'#c9e5cc66');halo.addColorStop(.45,'#9cbbab28');halo.addColorStop(1,'#9cbbab00');ctx.fillStyle=halo;ctx.fillRect(0,0,900,490);
  ctx.strokeStyle='#c7b98b';ctx.lineWidth=2;ctx.strokeRect(46,46,808,1108);
  ctx.strokeStyle='#c7b98b55';ctx.lineWidth=1;ctx.strokeRect(60,60,780,1080);
  const serif='"Songti SC","Noto Serif CJK SC","STSong","SimSun",serif',sans='"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  function line(text,y,size,color,font=serif,weight='400',max=732){ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.font=weight+' '+size+'px '+font;ctx.fillText(text,450,y,max)}
  function rule(y){ctx.beginPath();ctx.moveTo(275,y);ctx.lineTo(625,y);ctx.strokeStyle='#d3c69b88';ctx.lineWidth=1;ctx.stroke()}
  function poly(points,fill){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#ffffdf99';ctx.lineWidth=1.2;ctx.stroke()}
  line('B U D A O   ·   T R E A S U R E   '+record.id.split('').join(' '),108,22,'#d3c69b', 'Georgia,serif');
  ctx.beginPath();ctx.arc(450,236,90,0,Math.PI*2);ctx.strokeStyle='#d3c69b77';ctx.stroke();
  const prism=ctx.createLinearGradient(392,170,508,300);['#efaeaa','#f2c49b','#f3e1a4','#c7e3b9','#b3dcd9','#bfc8e9','#e1c0e2'].forEach((color,i)=>prism.addColorStop(i/6,color));
  ctx.save();ctx.shadowColor='#dafaff';ctx.shadowBlur=26;poly([[450,163],[503,205],[503,265],[450,309],[397,265],[397,205]],prism);ctx.restore();
  poly([[450,163],[450,215],[397,205]],'#ffe3ab');poly([[450,163],[503,205],[450,215]],'#e5b8f4');poly([[397,205],[450,215],[425,265],[397,265]],'#d6ba8f');poly([[503,205],[450,215],[475,265],[503,265]],'#a5b9e9');poly([[450,215],[475,265],[450,309],[425,265]],'#caf4e4');
  line(GIFT.title,377,42,'#d8cba5',serif);
  rule(433);
  line(GIFT.main,509,62,'#fff7df',serif,'600');
  GIFT.lines.forEach((s,i)=>line(s,610+i*65,39,'#e8e3ce'));
  rule(809);
  line(GIFT.verse,870,27,'#f4e9cb','Georgia,serif','italic');
  line(GIFT.reference,923,27,'#d8cba5',serif);
  const dedication=giftDedication(names);
  // Inscription is a discreet colophon detail, never another headline.
  if(dedication.length){
   ctx.save();
   if('letterSpacing' in ctx)ctx.letterSpacing='1.2px';
   dedication.forEach((s,i)=>{
    const y=dedication.length===1?1000:984+i*32;
    line(s,y,20,'#c2b48e',serif,'400',680);
   });
   ctx.restore();
  }
  line(GIFT.attribution,1083,22,'#d8cba5',serif);
  return true;
 }
 function chestRect(width,height){
  if(!(width>0&&height>0))return null;
  // Match the centered 480×300 SVG, rendered using background-size:cover.
  const scale=Math.max(width/480,height/300);
  const cx=width/2,cy=height/2+18*scale;
  const w=Math.max(44,48*scale),h=Math.max(44,30*scale);
  return {left:cx-w/2,top:cy-h/2,width:w,height:h};
 }
 function discoverTreasure(previous,now){
  const valid=previous?.treasureId==='001'&&typeof previous.firstDiscoveredAt==='string'&&Number.isFinite(Date.parse(previous.firstDiscoveredAt));
  return {treasureId:'001',firstDiscoveredAt:valid?previous.firstDiscoveredAt:now};
 }
 function nextVisit(previous,now){
  const valid=previous&&typeof previous==='object'&&typeof previous.firstEnteredAt==='string'&&Number.isFinite(Date.parse(previous.firstEnteredAt))&&Number.isSafeInteger(previous.grottoVisitCount)&&previous.grottoVisitCount>=1&&previous.grottoVisitCount<Number.MAX_SAFE_INTEGER;
  return {hasDiscoveredWaterfallEntrance:true,hasEnteredHiddenGrotto:true,firstEnteredAt:valid?previous.firstEnteredAt:now,grottoVisitCount:valid?previous.grottoVisitCount+1:1,lastEnteredAt:now};
 }
 function eligible(user,id){return !!(user&&user.sheep&&user.id!=null&&String(user.id)===String(id))}
 let instance=null;
 function mount(resident){
  if(!resident?.sheep||resident.id==null||!document.getElementById('pastureCore'))return;
  const id=String(resident.id);
  if(instance&&instance.id===id)return;
  if(instance)instance.destroy();
  const core=document.getElementById('pastureCore'),registration=document.getElementById('residentLayer');
  const entrance=document.createElement('button');
  entrance.type='button';entrance.className='grotto-entrance';entrance.setAttribute('aria-label','探索瀑布');
  const dialog=document.createElement('dialog');
  dialog.className='grotto-chamber';dialog.setAttribute('aria-labelledby','grotto-heading');
  dialog.innerHTML='<div class="grotto-scene" aria-hidden="true"></div><div class="grotto-water" aria-hidden="true"></div><section class="grotto-words"><h1 id="grotto-heading">水帘洞</h1><span>HIDDEN GROTTO</span><p class="grotto-purpose">来自基督信仰的生命寄语 · 自由阅读</p><p data-grotto-welcome hidden>你发现了一处隐藏之地。<br>有些珍宝，等待被寻见。</p></section><button type="button" class="grotto-chest" data-grotto-chest aria-label="开启木匣" aria-expanded="false" aria-controls="grotto-treasure001"></button><section id="grotto-treasure001" class="grotto-treasure" aria-labelledby="grotto-treasure-heading" hidden><div class="grotto-treasure-paper"><span class="grotto-treasure-no">TREASURE · 001</span><h2 id="grotto-treasure-heading" tabindex="-1">生命的宝贵</h2><p data-grotto-treasure-opening>你来到这里，寻找珍宝。<br>愿有一天，你也发现，<br><strong>你的生命何等宝贵。</strong></p><p class="grotto-treasure-reflection">你的价值，不由成绩、别人的评价，或一次失败来决定。</p><blockquote lang="en">Because you are precious in my eyes.</blockquote><p class="grotto-treasure-source">以赛亚书 43:4（节选） · 神向以色列表达珍爱的话语</p><p class="grotto-treasure-invitation">今天，愿你珍惜自己的生命，也珍惜身边每一个人。</p><section class="grotto-live-invitation"><button type="button" class="grotto-live-ritual" data-grotto-live-trigger aria-controls="grotto-live-message" aria-expanded="false"><span class="grotto-live-jewel" aria-hidden="true"><svg viewBox="0 0 120 120" focusable="false"><defs><linearGradient id="grotto-prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9eb7"/><stop offset=".16" stop-color="#ffc27b"/><stop offset=".33" stop-color="#fff3a0"/><stop offset=".5" stop-color="#85f5b8"/><stop offset=".66" stop-color="#7ceaff"/><stop offset=".83" stop-color="#aeb8ff"/><stop offset="1" stop-color="#eaa5ff"/></linearGradient><radialGradient id="grotto-jewel-halo"><stop stop-color="#edffff" stop-opacity=".8"/><stop offset=".45" stop-color="#9fddff" stop-opacity=".35"/><stop offset="1" stop-color="#9fddff" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="60" r="56" fill="url(#grotto-jewel-halo)"/><circle cx="60" cy="60" r="45" fill="none" stroke="#f9e7b2" stroke-opacity=".52" stroke-width=".7"/><circle cx="60" cy="60" r="50" fill="none" stroke="#e1d8ff" stroke-opacity=".35" stroke-width=".6"/><path d="M60 17 89 41 89 77 60 103 31 77 31 41Z" fill="url(#grotto-prism)" stroke="#fffce9" stroke-width="1.2"/><path d="M60 17 60 45 31 41Z" fill="#ffe8ad" fill-opacity=".87"/><path d="M60 17 89 41 60 45Z" fill="#ffc1e7" fill-opacity=".78"/><path d="M31 41 60 45 46 77 31 77Z" fill="#f6b475" fill-opacity=".66"/><path d="M89 41 60 45 74 77 89 77Z" fill="#a5b7ff" fill-opacity=".7"/><path d="M60 45 74 77 60 103 46 77Z" fill="#c2fff2" fill-opacity=".86"/><path d="M31 77 46 77 60 103Z" fill="#8be5af" fill-opacity=".76"/><path d="M89 77 74 77 60 103Z" fill="#c1a2f5" fill-opacity=".8"/><path d="M60 17V45L31 41M60 45 89 41M60 45 46 77H31M60 45 74 77H89M46 77 60 103 74 77" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".8"/><path d="M60 35 63 43 72 45 63 48 60 56 57 48 48 45 57 43Z" fill="#fff"/><path d="M18 30 20 35 25 37 20 39 18 44 16 39 11 37 16 35ZM100 76 102 82 108 84 102 86 100 92 98 86 92 84 98 82Z" fill="#fff3cf"/></svg></span><span>将珍宝带回生活</span><span class="grotto-live-ritual-en" lang="en">LIVE THE TREASURE</span></button><div id="grotto-live-message" class="grotto-live-body" data-grotto-live hidden><div class="grotto-live-message" aria-live="polite" aria-atomic="true"><span class="grotto-live-kicker">LIVE · 活出</span><h3 data-grotto-live-title></h3><p data-grotto-live-text></p></div><p class="grotto-live-freedom">不必现在去做，也不必回来汇报。你可以自由选择，不需要证明什么。</p><button type="button" class="grotto-live-dismiss" data-grotto-live-dismiss>收起寄语</button></div></section><section class="grotto-give"><button type="button" class="grotto-give-trigger" data-grotto-give-trigger aria-expanded="false" aria-controls="grotto-gift-card"><span aria-hidden="true">✧</span> 送出这份珍宝<span class="grotto-give-en" lang="en">GIVE THE TREASURE</span></button><div id="grotto-gift-card" data-grotto-gift hidden><canvas class="grotto-gift-canvas" width="900" height="1200" role="img" aria-label="珍宝卡：生命的宝贵"></canvas><div class="grotto-gift-inscription"><button type="button" class="grotto-gift-inscribe" data-grotto-gift-inscribe aria-controls="grotto-gift-dedication" aria-expanded="false">题写此卡 <span aria-hidden="true">✧</span></button><div id="grotto-gift-dedication" class="grotto-gift-dedication" data-grotto-gift-dedication hidden><label class="grotto-gift-line"><span>为</span><input type="text" data-grotto-gift-to maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="为谁而留" placeholder="名讳或昵称"><span>而留</span></label><label class="grotto-gift-line"><input type="text" data-grotto-gift-from maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="谁谨赠" placeholder="名讳或昵称"><span>谨赠</span></label><p>随心题写，留白亦佳。姓名仅在当前页面用于制卡；保存或复制后将随卡片呈现。</p><button type="button" class="grotto-gift-inscribe" data-grotto-gift-inscribe-done>题写完毕</button></div></div><p class="grotto-gift-hint">送给你熟悉的人，或留给自己。不需要对方注册，也不需要回应。</p><details class="grotto-gift-text"><summary>文字版寄语</summary><p data-grotto-gift-text tabindex="-1"></p></details><div class="grotto-gift-actions"><button type="button" data-grotto-gift-save>保存珍宝卡</button><button type="button" data-grotto-gift-copy>复制寄语</button><button type="button" data-grotto-gift-close>收起</button></div><p class="grotto-gift-status" data-grotto-gift-status role="status"></p></div></section><p class="grotto-treasure-note" data-grotto-treasure-note></p><div class="grotto-treasure-actions"><button type="button" data-grotto-treasure-back>合上古卷</button><button type="button" class="grotto-treasure-leave" data-grotto-treasure-leave>返回牧场</button></div></div></section><section class="grotto-wonder" data-grotto-wonder hidden aria-label="地下星海"><div class="grotto-wonder-stage" data-grotto-wonder-stage></div><button type="button" class="grotto-wonder-return" data-grotto-wonder-return>‹ 返回水帘洞</button></section><div class="grotto-controls"><button type="button" data-grotto-explore hidden>沿水而行</button><button type="button" data-grotto-sound aria-pressed="false">环境声：关</button><button type="button" data-grotto-exit autofocus>沿原路离开</button></div>';
  const welcome=dialog.querySelector('[data-grotto-welcome]'),exit=dialog.querySelector('[data-grotto-exit]'),sound=dialog.querySelector('[data-grotto-sound]');
  const chest=dialog.querySelector('[data-grotto-chest]'),treasure=dialog.querySelector('.grotto-treasure'),treasureHeading=dialog.querySelector('#grotto-treasure-heading'),treasureBack=dialog.querySelector('[data-grotto-treasure-back]'),treasureNote=dialog.querySelector('[data-grotto-treasure-note]');
  const treasureNo=dialog.querySelector('.grotto-treasure-no'),treasureOpening=dialog.querySelector('[data-grotto-treasure-opening]'),treasureReflection=dialog.querySelector('.grotto-treasure-reflection'),treasureVerse=dialog.querySelector('.grotto-treasure-paper blockquote'),treasureSource=dialog.querySelector('.grotto-treasure-source'),treasureInvitation=dialog.querySelector('.grotto-treasure-invitation');
  let currentTreasure=TREASURES[0],openedForVisit=false;
  function renderTreasure(record){
   treasureNo.textContent='TREASURE · '+record.id;treasureHeading.textContent=record.gift.title;
   const emph=document.createElement('strong');emph.textContent=record.opening[2];
   treasureOpening.replaceChildren(document.createTextNode(record.opening[0]),document.createElement('br'),document.createTextNode(record.opening[1]),document.createElement('br'),emph);
   treasureReflection.textContent=record.reflection;treasureVerse.textContent=record.gift.verse;
   treasureSource.textContent=record.gift.reference+' · '+record.context;
   treasureInvitation.textContent=record.invitation;
  }
  const liveInvitation=dialog.querySelector('[data-grotto-live]'),treasureLeave=dialog.querySelector('[data-grotto-treasure-leave]');
  const liveTrigger=dialog.querySelector('[data-grotto-live-trigger]'),liveTitle=dialog.querySelector('[data-grotto-live-title]'),liveText=dialog.querySelector('[data-grotto-live-text]'),liveDismiss=dialog.querySelector('[data-grotto-live-dismiss]');
  const giftTrigger=dialog.querySelector('[data-grotto-give-trigger]'),giftPanel=dialog.querySelector('[data-grotto-gift]'),giftCanvas=dialog.querySelector('.grotto-gift-canvas'),giftCopy=dialog.querySelector('[data-grotto-gift-copy]'),giftSave=dialog.querySelector('[data-grotto-gift-save]'),giftClose=dialog.querySelector('[data-grotto-gift-close]'),giftTextNode=dialog.querySelector('[data-grotto-gift-text]'),giftStatus=dialog.querySelector('[data-grotto-gift-status]');
  const giftFrom=dialog.querySelector('[data-grotto-gift-from]'),giftTo=dialog.querySelector('[data-grotto-gift-to]');
  const giftInscription=dialog.querySelector('[data-grotto-gift-inscribe]'),giftEditor=dialog.querySelector('[data-grotto-gift-dedication]'),giftInscriptionDone=dialog.querySelector('[data-grotto-gift-inscribe-done]');
  const giftNames=()=>({from:giftFrom.value,to:giftTo.value});
  function setGiftEditor(open,restoreFocus=false){
   giftEditor.hidden=!open;giftInscription.setAttribute('aria-expanded',String(open));
   giftInscription.hidden=open;
   if(open)giftTo.focus({preventScroll:true});
   else if(restoreFocus)giftInscription.focus({preventScroll:true});
  }
  giftTextNode.textContent=giftText();giftCanvas.setAttribute('aria-label',giftText());
  let giftReady=false,giftEpoch=0;
  function hideGift(restoreFocus=false){
   giftEpoch++;giftPanel.hidden=true;giftTrigger.setAttribute('aria-expanded','false');giftStatus.textContent='';setGiftEditor(false);
   giftFrom.value='';giftTo.value='';giftTextNode.textContent=giftText({},currentTreasure);giftCanvas.setAttribute('aria-label',giftText({},currentTreasure));
   giftCanvas.width=900;giftReady=false;giftTextNode.closest('details').open=false;
   if(restoreFocus)giftTrigger.focus({preventScroll:true});
  }
  function showGift(){
   if(disposed||!dialog.open||treasure.hidden)return;
   if(!giftPanel.hidden){hideGift(true);return}
   giftPanel.hidden=false;giftTrigger.setAttribute('aria-expanded','true');
   refreshGift();
  }
  function refreshGift(){
   if(giftPanel.hidden||!dialog.open)return;
   giftEpoch++;
   const names=giftNames(),text=giftText(names,currentTreasure);
   giftTextNode.textContent=text;giftCanvas.setAttribute('aria-label',text);
   try{giftReady=drawGiftCard(giftCanvas,names,currentTreasure)}catch(_){giftReady=false}
   giftCanvas.hidden=!giftReady;giftSave.disabled=!giftReady;
   giftStatus.textContent=giftReady?'':'此设备暂不能生成图片，仍可复制文字寄语。';
  }
  function saveGift(){
   if(!giftReady||giftPanel.hidden||!dialog.open)return;
   try{
    const a=document.createElement('a');a.href=giftCanvas.toDataURL('image/png');a.download='BUDAO-treasure-'+currentTreasure.id+'.png';document.body.append(a);a.click();a.remove();
    giftStatus.textContent='已请求保存 PNG；如浏览器打开预览，可长按图片保存。';
   }catch(_){giftStatus.textContent='此设备暂不能保存图片，可复制文字寄语。'}
  }
  async function copyGift(){
   if(giftPanel.hidden||!dialog.open)return;
   const epoch=giftEpoch;
   try{
    await navigator.clipboard.writeText(giftText(giftNames(),currentTreasure));
    if(epoch===giftEpoch&&!giftPanel.hidden)giftStatus.textContent='寄语已复制。';
   }catch(_){
    if(epoch!==giftEpoch||giftPanel.hidden)return;
    giftTextNode.closest('details').open=true;giftTextNode.focus();
    const selection=window.getSelection?.();
    if(selection){const range=document.createRange();range.selectNodeContents(giftTextNode);selection.removeAllRanges();selection.addRange(range)}
    giftStatus.textContent='自动复制不可用，请长按或使用系统复制功能。';
   }
  }
  let liveForVisit=null;
  function hideLive(restoreFocus=false){
   liveInvitation.hidden=true;liveInvitation.classList.remove('grotto-live-reveal');liveTrigger.setAttribute('aria-expanded','false');
   if(restoreFocus)liveTrigger.focus({preventScroll:true});
  }
  function revealLive(){
   if(disposed||!dialog.open||treasure.hidden||!liveForVisit||!liveInvitation.hidden)return;
   const invitation=liveForVisit;
   liveTitle.textContent=invitation.title;liveText.textContent=invitation.body;
   liveInvitation.hidden=false;liveTrigger.setAttribute('aria-expanded','true');
   liveInvitation.classList.remove('grotto-live-reveal');void liveInvitation.offsetWidth;liveInvitation.classList.add('grotto-live-reveal');
  }
  let busy=false,disposed=false,sequence=0,audio=null,controller=null,sessionVisit=null,sessionTreasure=null;
  const treasureKey=TREASURE_KEY+encodeURIComponent(id);
  function readTreasure(){
   try{
    const saved=JSON.parse(localStorage.getItem(treasureKey)||'null');
    if(saved?.treasureId==='001'&&typeof saved.firstDiscoveredAt==='string'&&Number.isFinite(Date.parse(saved.firstDiscoveredAt)))return saved;
   }catch(_){}
   return sessionTreasure;
  }
  function refreshTreasure(){
   const found=openedForVisit;
   dialog.classList.toggle('grotto-chest-open',found);
   chest.setAttribute('aria-label',found?'再次阅读珍宝':'开启木匣');
  }
  function hideTreasure(restoreFocus=false){
   treasure.hidden=true;hideLive();hideGift();chest.inert=false;dialog.querySelector('.grotto-controls').inert=false;chest.setAttribute('aria-expanded','false');
   if(restoreFocus&&dialog.open)chest.focus({preventScroll:true});
  }
  function revealTreasure(){
   if(!dialog.open||disposed||!treasure.hidden||activeWonder)return;
   // Preserve the legacy 001 discovery date, but do not build a collection history.
   if(currentTreasure.id==='001'&&!readTreasure()){
    sessionTreasure=discoverTreasure(null,new Date().toISOString());
    try{localStorage.setItem(treasureKey,JSON.stringify(sessionTreasure))}catch(_){}
   }
   openedForVisit=true;renderTreasure(currentTreasure);
   refreshTreasure();hideLive();treasure.hidden=false;hideGift();treasure.scrollTop=0;
   treasureNote.textContent='本次珍宝可反复阅读。离开后再进入，将遇见下一份寄语。';
   chest.setAttribute('aria-expanded','true');
   chest.inert=true;dialog.querySelector('.grotto-controls').inert=true;
   treasureHeading.focus({preventScroll:true});
  }
  const key=KEY+encodeURIComponent(id);
  function layout(){
   const bounds=entranceRect(innerWidth,innerHeight);
   if(bounds)for(const [k,v] of Object.entries(bounds))entrance.style[k]=v+'px';
   if(dialog.open){const r=dialog.getBoundingClientRect(),box=chestRect(r.width,r.height);if(box)for(const [k,v] of Object.entries(box))chest.style[k]=v+'px';}
  }
  function stopAudio(){
   if(audio){try{audio.source.stop();audio.context.close().catch(()=>{})}catch(_){}audio=null}
   sound.setAttribute('aria-pressed','false');sound.textContent='环境声：关';
  }
  async function startAudio(){
   if(audio){stopAudio();return}
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   let context;
   try{
    context=new Audio();
    const length=context.sampleRate*3,buffer=context.createBuffer(1,length,context.sampleRate),samples=buffer.getChannelData(0);
    let last=0;
    for(let i=0;i<length;i++){last=(last+0.018*(Math.random()*2-1))/.998;last=Math.max(-1,Math.min(1,last));samples[i]=last*.18+(Math.random()*2-1)*.035;}
    const source=context.createBufferSource();source.buffer=buffer;source.loop=true;
    const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1100;
    const gain=context.createGain();gain.gain.value=.15;
    source.connect(filter).connect(gain).connect(context.destination);source.start();
    audio={context,source};
    await context.resume();
    if(!dialog.open||disposed){stopAudio();return}
    sound.setAttribute('aria-pressed','true');sound.textContent='环境声：开';
   }catch(_){if(audio?.context===context)stopAudio();else if(context)context.close().catch(()=>{})}
  }
  function visit(){
   let prior=sessionVisit;
   try{prior=JSON.parse(localStorage.getItem(key)||'null')||prior}catch(_){}
   sessionVisit=nextVisit(prior,new Date().toISOString());
   try{localStorage.setItem(key,JSON.stringify(sessionVisit))}catch(_){}
   return sessionVisit;
  }
  const wonder=dialog.querySelector("[data-grotto-wonder]"),wonderStage=dialog.querySelector("[data-grotto-wonder-stage]"),wonderReturn=dialog.querySelector("[data-grotto-wonder-return]"),wonderEntry=dialog.querySelector("[data-grotto-explore]");
  let activeWonder=null;
  wonderEntry.hidden=typeof window.BudaoGrottoHiddenSky?.mount!=="function";
  function closeWonder(restoreFocus=false){
   if(activeWonder){try{activeWonder.destroy()}finally{activeWonder=null}}
   wonderStage.replaceChildren();wonder.hidden=true;
   chest.inert=!treasure.hidden;dialog.querySelector(".grotto-controls").inert=!treasure.hidden;
   if(restoreFocus&&dialog.open)wonderEntry.focus({preventScroll:true});
  }
  function openWonder(){
   if(disposed||!dialog.open||!treasure.hidden||!registration?.hidden||activeWonder||wonderEntry.hidden)return;
   stopAudio();wonder.hidden=false;chest.inert=true;dialog.querySelector(".grotto-controls").inert=true;
   try{
    if(window.BudaoGrottoRooms) activeWonder=window.BudaoGrottoRooms.mount(wonderStage);
    else activeWonder=window.BudaoGrottoHiddenSky.mount(wonderStage);
    wonderReturn.focus({preventScroll:true})
   }
   catch(_){closeWonder(true)}
  }
  wonderEntry.addEventListener("click",openWonder);
  wonderReturn.addEventListener("click",()=>closeWonder(true));
  function close(){
   closeWonder();
   sequence++;busy=false;controller?.abort();controller=null;liveForVisit=null;openedForVisit=false;stopAudio();hideTreasure();
   entrance.classList.remove('grotto-discovering');
   if(dialog.open)dialog.close();
  }
  async function open(){
   if(disposed||busy||dialog.open||!registration?.hidden||!core.contentWindow)return;
   busy=true;const token=++sequence;
   controller=new AbortController();
   entrance.classList.add('grotto-discovering');
   try{
    // Server-issued session, rechecked on every entry; no new API or identity collection.
    const response=await fetch('/api/pasture-auth',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
    if(!response.ok)return;
    const data=await response.json();
    if(disposed||token!==sequence||!registration.hidden||data.ok===false||!eligible(data.user,id))return;
    dialog.showModal();
    const state=visit();currentTreasure=treasureForVisit(state.grottoVisitCount);liveForVisit=currentTreasure.live;openedForVisit=false;
    hideTreasure();refreshTreasure();layout();welcome.hidden=state.grottoVisitCount!==1;
    dialog.classList.remove('grotto-entering');void dialog.offsetWidth;dialog.classList.add('grotto-entering');
    exit.focus({preventScroll:true});
   }catch(_){/* fail closed, stay in the pasture */}
   finally{if(token===sequence){busy=false;controller=null;entrance.classList.remove('grotto-discovering')}}
  }
  entrance.addEventListener('click',open);
  exit.addEventListener('click',close);
  chest.addEventListener('click',revealTreasure);
  treasureBack.addEventListener('click',()=>hideTreasure(true));
  treasureLeave.addEventListener('click',close);
  liveTrigger.addEventListener('click',revealLive);
  liveDismiss.addEventListener('click',()=>hideLive(true));
  giftTrigger.addEventListener('click',showGift);
  giftClose.addEventListener('click',()=>hideGift(true));
  giftSave.addEventListener('click',saveGift);
  giftCopy.addEventListener('click',copyGift);
  giftFrom.addEventListener('input',refreshGift);
  giftTo.addEventListener('input',refreshGift);
  giftInscription.addEventListener('click',()=>setGiftEditor(true));
  giftInscriptionDone.addEventListener('click',()=>setGiftEditor(false,true));
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(activeWonder){closeWonder(true);return}if(!treasure.hidden)hideTreasure(true);else close()});
  dialog.addEventListener('close',()=>{closeWonder();hideTreasure();stopAudio();dialog.classList.remove('grotto-entering');if(!disposed)entrance.focus({preventScroll:true})});
  sound.addEventListener('click',startAudio);
  const visibility=()=>{if(document.hidden)stopAudio()};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('resize',layout,{passive:true});
  document.body.append(entrance,dialog);layout();
  instance={id,destroy(){disposed=true;close();window.removeEventListener('resize',layout);document.removeEventListener('visibilitychange',visibility);entrance.remove();dialog.remove();instance=null}};
 }
 return Object.freeze({mount,entranceRect,chestRect,discoverTreasure,nextVisit,eligible,nextLiveInvitation,invitationForVisit,giftText,drawGiftCard,giftName,giftDedication,treasureForVisit});
});
