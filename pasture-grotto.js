/* BUDAO Hidden Grotto · Phases 1–3. No external media, dependencies or server writes. */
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
  dialog.innerHTML='<div class="grotto-scene" aria-hidden="true"></div><div class="grotto-water" aria-hidden="true"></div><section class="grotto-words"><h1 id="grotto-heading">水帘洞</h1><span>HIDDEN GROTTO</span><p class="grotto-purpose">来自基督信仰的生命寄语 · 自由阅读</p><p data-grotto-welcome hidden>你发现了一处隐藏之地。<br>有些珍宝，等待被寻见。</p></section><button type="button" class="grotto-chest" data-grotto-chest aria-label="开启木匣" aria-expanded="false" aria-controls="grotto-treasure001"></button><section id="grotto-treasure001" class="grotto-treasure" aria-labelledby="grotto-treasure-heading" hidden><div class="grotto-treasure-paper"><span class="grotto-treasure-no">TREASURE · 001</span><h2 id="grotto-treasure-heading" tabindex="-1">生命的宝贵</h2><p>你来到这里，寻找珍宝。<br>愿有一天，你也发现，<br><strong>你的生命何等宝贵。</strong></p><p class="grotto-treasure-reflection">你的价值，不由成绩、别人的评价，或一次失败来决定。</p><blockquote lang="en">Because you are precious in my eyes.</blockquote><p class="grotto-treasure-source">以赛亚书 43:4（节选） · 神向以色列表达珍爱的话语</p><p class="grotto-treasure-invitation">今天，愿你珍惜自己的生命，也珍惜身边每一个人。</p><section class="grotto-live-invitation"><button type="button" class="grotto-live-ritual" data-grotto-live-trigger aria-controls="grotto-live-message" aria-expanded="false"><span class="grotto-live-jewel" aria-hidden="true"><svg viewBox="0 0 120 120" focusable="false"><defs><linearGradient id="grotto-prism" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9eb7"/><stop offset=".16" stop-color="#ffc27b"/><stop offset=".33" stop-color="#fff3a0"/><stop offset=".5" stop-color="#85f5b8"/><stop offset=".66" stop-color="#7ceaff"/><stop offset=".83" stop-color="#aeb8ff"/><stop offset="1" stop-color="#eaa5ff"/></linearGradient><radialGradient id="grotto-jewel-halo"><stop stop-color="#edffff" stop-opacity=".8"/><stop offset=".45" stop-color="#9fddff" stop-opacity=".35"/><stop offset="1" stop-color="#9fddff" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="60" r="56" fill="url(#grotto-jewel-halo)"/><circle cx="60" cy="60" r="45" fill="none" stroke="#f9e7b2" stroke-opacity=".52" stroke-width=".7"/><circle cx="60" cy="60" r="50" fill="none" stroke="#e1d8ff" stroke-opacity=".35" stroke-width=".6"/><path d="M60 17 89 41 89 77 60 103 31 77 31 41Z" fill="url(#grotto-prism)" stroke="#fffce9" stroke-width="1.2"/><path d="M60 17 60 45 31 41Z" fill="#ffe8ad" fill-opacity=".87"/><path d="M60 17 89 41 60 45Z" fill="#ffc1e7" fill-opacity=".78"/><path d="M31 41 60 45 46 77 31 77Z" fill="#f6b475" fill-opacity=".66"/><path d="M89 41 60 45 74 77 89 77Z" fill="#a5b7ff" fill-opacity=".7"/><path d="M60 45 74 77 60 103 46 77Z" fill="#c2fff2" fill-opacity=".86"/><path d="M31 77 46 77 60 103Z" fill="#8be5af" fill-opacity=".76"/><path d="M89 77 74 77 60 103Z" fill="#c1a2f5" fill-opacity=".8"/><path d="M60 17V45L31 41M60 45 89 41M60 45 46 77H31M60 45 74 77H89M46 77 60 103 74 77" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".8"/><path d="M60 35 63 43 72 45 63 48 60 56 57 48 48 45 57 43Z" fill="#fff"/><path d="M18 30 20 35 25 37 20 39 18 44 16 39 11 37 16 35ZM100 76 102 82 108 84 102 86 100 92 98 86 92 84 98 82Z" fill="#fff3cf"/></svg></span><span>将珍宝带回生活</span><span class="grotto-live-ritual-en" lang="en">LIVE THE TREASURE</span></button><div id="grotto-live-message" class="grotto-live-body" data-grotto-live hidden><div class="grotto-live-message" aria-live="polite" aria-atomic="true"><span class="grotto-live-kicker">LIVE · 活出</span><h3 data-grotto-live-title></h3><p data-grotto-live-text></p></div><p class="grotto-live-freedom">不必现在去做，也不必回来汇报。你可以自由选择，不需要证明什么。</p><button type="button" class="grotto-live-dismiss" data-grotto-live-dismiss>收起寄语</button></div></section><p class="grotto-treasure-note" data-grotto-treasure-note></p><div class="grotto-treasure-actions"><button type="button" data-grotto-treasure-back>合上古卷</button><button type="button" class="grotto-treasure-leave" data-grotto-treasure-leave>返回牧场</button></div></div></section><div class="grotto-controls"><button type="button" data-grotto-sound aria-pressed="false">环境声：关</button><button type="button" data-grotto-exit autofocus>沿原路离开</button></div>';
  const welcome=dialog.querySelector('[data-grotto-welcome]'),exit=dialog.querySelector('[data-grotto-exit]'),sound=dialog.querySelector('[data-grotto-sound]');
  const chest=dialog.querySelector('[data-grotto-chest]'),treasure=dialog.querySelector('.grotto-treasure'),treasureHeading=dialog.querySelector('#grotto-treasure-heading'),treasureBack=dialog.querySelector('[data-grotto-treasure-back]'),treasureNote=dialog.querySelector('[data-grotto-treasure-note]');
  const liveInvitation=dialog.querySelector('[data-grotto-live]'),treasureLeave=dialog.querySelector('[data-grotto-treasure-leave]');
  const liveTrigger=dialog.querySelector('[data-grotto-live-trigger]'),liveTitle=dialog.querySelector('[data-grotto-live-title]'),liveText=dialog.querySelector('[data-grotto-live-text]'),liveDismiss=dialog.querySelector('[data-grotto-live-dismiss]');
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
   const found=!!readTreasure();
   dialog.classList.toggle('grotto-chest-open',found);
   chest.setAttribute('aria-label',found?'再次阅读珍宝':'开启木匣');
  }
  function hideTreasure(restoreFocus=false){
   treasure.hidden=true;hideLive();chest.inert=false;dialog.querySelector('.grotto-controls').inert=false;chest.setAttribute('aria-expanded','false');
   if(restoreFocus&&dialog.open)chest.focus({preventScroll:true});
  }
  function revealTreasure(){
   if(!dialog.open||disposed||!treasure.hidden)return;
   sessionTreasure=discoverTreasure(readTreasure(),new Date().toISOString());
   let saved=false;
   try{localStorage.setItem(treasureKey,JSON.stringify(sessionTreasure));saved=true}catch(_){}
   refreshTreasure();hideLive();treasure.hidden=false;treasure.scrollTop=0;
   treasureNote.textContent=saved?'首次发现记录仅保存在此浏览器。你可以随时回来阅读。':'你可以再次打开木匣阅读；当前浏览器未能保存发现记录。';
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
  function close(){
   sequence++;busy=false;controller?.abort();controller=null;liveForVisit=null;stopAudio();hideTreasure();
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
    dialog.showModal();hideTreasure();refreshTreasure();layout();
    const state=visit();liveForVisit=invitationForVisit(state.grottoVisitCount);welcome.hidden=state.grottoVisitCount!==1;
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
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!treasure.hidden)hideTreasure(true);else close()});
  dialog.addEventListener('close',()=>{hideTreasure();stopAudio();dialog.classList.remove('grotto-entering');if(!disposed)entrance.focus({preventScroll:true})});
  sound.addEventListener('click',startAudio);
  const visibility=()=>{if(document.hidden)stopAudio()};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('resize',layout,{passive:true});
  document.body.append(entrance,dialog);layout();
  instance={id,destroy(){disposed=true;close();window.removeEventListener('resize',layout);document.removeEventListener('visibilitychange',visibility);entrance.remove();dialog.remove();instance=null}};
 }
 return Object.freeze({mount,entranceRect,chestRect,discoverTreasure,nextVisit,eligible,nextLiveInvitation,invitationForVisit});
});
