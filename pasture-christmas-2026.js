(()=>{'use strict';
 const btn=document.getElementById('mailBtn');if(!btn)return;
 let pending=null,dialog=null;
 function openCard(){
  if(!dialog){
   dialog=document.createElement('dialog');dialog.setAttribute('aria-label','CHRISTMAS 2026 · 原野有光');
   dialog.style.cssText='border:0;border-radius:8px;padding:12px;background:#f7edd8;max-width:94vw;max-height:94dvh;box-shadow:0 6px 35px #0007;z-index:10000;';
   const close=document.createElement('button');close.type='button';close.textContent='关闭';close.style.cssText='display:block;margin:0 0 8px auto;padding:6px 12px;color:#604b32;background:none;border:1px solid #b4a081;border-radius:4px;cursor:pointer;';
   const img=document.createElement('img');img.src='/pasture-assets/christmas-2026.png';img.alt='原野有光 · CHRISTMAS 2026 · budao.org';img.style.cssText='display:block;width:min(86vw,calc(78dvh * 1122 / 1402));max-width:560px;height:auto;margin:auto;';
   close.onclick=()=>dialog.close();dialog.append(close,img);document.body.append(dialog);
  }
  if(!dialog.open)dialog.showModal();
 }
 async function mount(){
  if(window.BudaoMailbox)return window.BudaoMailbox.mount();
  if(pending)return pending;
  pending=(async()=>{
   try{
    const r=await fetch('/api/pasture-auth?christmas2026=1',{credentials:'same-origin',cache:'no-store'});
    if(!r.ok||!(await r.json()).card)return;
    btn.classList.remove('pasture-feature-locked');btn.removeAttribute('aria-disabled');btn.setAttribute('role','button');btn.tabIndex=0;
    btn.title='牧场来信 · CHRISTMAS 2026';btn.setAttribute('aria-label','信箱，圣诞贺卡');
    const label=Array.from(btn.childNodes).find(n=>n.nodeType===3&&n.textContent.includes('信箱'));
    if(label)label.textContent='信箱 · 1封';
    btn.onclick=openCard;btn.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openCard()}};
   }catch(_){/* Keep the existing locked state if authentication is unavailable. */}
   finally{pending=null}
  })();return pending;
 }
 window.BudaoChristmas2026=Object.freeze({mount});
})();
