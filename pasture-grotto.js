/* BUDAO Hidden Grotto · Phase 1. No external media, dependencies or server writes. */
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
  dialog.innerHTML='<div class="grotto-scene" aria-hidden="true"></div><div class="grotto-water" aria-hidden="true"></div><section class="grotto-words"><h1 id="grotto-heading">水帘洞</h1><span>HIDDEN GROTTO</span><p data-grotto-welcome hidden>你发现了一处隐藏之地。<br>有些珍宝，等待被寻见。</p></section><div class="grotto-controls"><button type="button" data-grotto-sound aria-pressed="false">环境声：关</button><button type="button" data-grotto-exit autofocus>沿原路离开</button></div>';
  const welcome=dialog.querySelector('[data-grotto-welcome]'),exit=dialog.querySelector('[data-grotto-exit]'),sound=dialog.querySelector('[data-grotto-sound]');
  let busy=false,disposed=false,sequence=0,audio=null,controller=null,sessionVisit=null;
  const key=KEY+encodeURIComponent(id);
  function layout(){
   const bounds=entranceRect(innerWidth,innerHeight);
   if(bounds)for(const [k,v] of Object.entries(bounds))entrance.style[k]=v+'px';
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
   sequence++;busy=false;controller?.abort();controller=null;stopAudio();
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
    const state=visit();welcome.hidden=state.grottoVisitCount!==1;
    dialog.classList.remove('grotto-entering');void dialog.offsetWidth;dialog.classList.add('grotto-entering');
    exit.focus({preventScroll:true});
   }catch(_){/* fail closed, stay in the pasture */}
   finally{if(token===sequence){busy=false;controller=null;entrance.classList.remove('grotto-discovering')}}
  }
  entrance.addEventListener('click',open);
  exit.addEventListener('click',close);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
  dialog.addEventListener('close',()=>{stopAudio();dialog.classList.remove('grotto-entering');if(!disposed)entrance.focus({preventScroll:true})});
  sound.addEventListener('click',startAudio);
  const visibility=()=>{if(document.hidden)stopAudio()};
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('resize',layout,{passive:true});
  document.body.append(entrance,dialog);layout();
  instance={id,destroy(){disposed=true;close();window.removeEventListener('resize',layout);document.removeEventListener('visibilitychange',visibility);entrance.remove();dialog.remove();instance=null}};
 }
 return Object.freeze({mount,entranceRect,nextVisit,eligible});
});
