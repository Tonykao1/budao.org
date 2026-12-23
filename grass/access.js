(()=>{
 const reason=document.querySelector('#reason');
 let flags=null,user=null,checking=false;
 function close(){
  if(['arming','recording','paused','finalizing'].includes(window.__myGrassJourneySnapshot?.phase)||document.querySelector('[data-action="backup-secure"]:disabled:not([aria-disabled])')){
   alert('请先结束录音并等候保存或备份完成。');return;
  }
  if(parent!==window)parent.postMessage('grass-close',location.origin);
  else location.replace('/tonglu.html');
 }
 document.querySelector('#back').onclick=close;
 window.PastureResidentGate=Object.freeze({feature:key=>flags?.[key]||"hidden",getResident:()=>user,canUseGrass:()=>!!user});
 async function verify(){
  if(checking)return;
  checking=true;
  try{
   const r=await fetch('/api/pasture-auth?grass=1',{cache:'no-store',credentials:'same-origin'});
   if(!r.ok)throw Error();
   const {user:u,card,grass,cardStatusUnavailable}=await r.json();
   if(cardStatusUnavailable)throw Error();
   if(user&&u?.id!==user.id)return location.reload();
   if(!u||!u.sheep||!u.cardActivated||card?.status!=='ACTIVATED'){
    if(user)return location.reload();
    reason.textContent=u?'「我的牧草」需要先激活本人的步道卡。请返回牧场查看步道卡。':'请先返回牧场登录。';return;
   }
   if(grass?.workspace!=='open'){
    if(user)return location.reload();
    reason.textContent=grass?.workspace==='paused'?'我的牧草暂时停用。已存的本机古卷仍保留，请勿清理浏览器数据。':'我的牧草暂未开放。';return;
   }
   if(!user)flags=Object.freeze(grass);
   if(user){reason.hidden=true;document.body.classList.add("grassbook-open")}else{
    if(!sessionStorage.getItem('grass.local.notice.'+u.id)){
     if(!confirm('古卷和录音只保存在这个浏览器，换机或清理数据前请先加密备份。请使用私人设备。\n\n朗读和默录都会使用麦克风并保留实际声音。和合本从 jsDelivr 读取。选择 ESV 时，服务器向 Crossway 请求经文位置。继续进入吗？'))return close();
     sessionStorage.setItem('grass.local.notice.'+u.id,'1');
    }
    user=Object.freeze({id:u.id});
    reason.hidden=true;
    document.body.classList.add('grassbook-open');
    window.dispatchEvent(new Event('pasture-open-grass-after-check-v1'));
   }
  }catch{
   if(user){
    document.body.classList.remove('grassbook-open');reason.hidden=false;
    reason.textContent='当前无法核对账号，联网后请点击此处重试。';reason.onclick=verify;return;
   }
   reason.textContent='暂时无法核对步道卡，请返回牧场重试。';
  }finally{checking=false}
 }
 addEventListener('DOMContentLoaded',verify);
 addEventListener('pageshow',e=>{if(e.persisted)verify()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify()});
})();
