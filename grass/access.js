(()=>{
 const reason=document.querySelector('#reason');
 let user=null,checking=false;
 function close(){
  if(document.querySelector('[data-action="backup-secure"]:disabled')&&!confirm('当前操作可能还未保存，确定离开吗？'))return;
  if(parent!==window)parent.postMessage('grass-close',location.origin);
  else location.replace('/tonglu.html');
 }
 document.querySelector('#back').onclick=close;
 window.PastureResidentGate=Object.freeze({getResident:()=>user,canUseGrass:()=>!!user});
 async function verify(){
  if(checking)return;
  checking=true;
  try{
   const r=await fetch('/api/pasture-auth',{cache:'no-store',credentials:'same-origin'});
   if(!r.ok)throw Error();
   const {user:u,card,cardStatusUnavailable}=await r.json();
   if(cardStatusUnavailable)throw Error();
   if(user&&u?.id!==user.id)return location.reload();
   if(!u||!u.sheep||!u.cardActivated||card?.status!=='ACTIVATED'){
    if(user)return location.reload();
    reason.textContent=u?'「我的牧草」需要先激活本人的步道卡。请返回牧场查看步道卡。':'请先返回牧场登录。';return;
   }
   if(!user){
    user=Object.freeze({id:u.id});
    reason.hidden=true;
    document.body.classList.add('grassbook-open');
    window.dispatchEvent(new Event('pasture-open-grass-after-check-v1'));
   }
  }catch{
   if(user)return location.reload();
   reason.textContent='暂时无法核对步道卡，请返回牧场重试。';
  }finally{checking=false}
 }
 addEventListener('DOMContentLoaded',verify);
 addEventListener('pageshow',e=>{if(e.persisted)verify()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify()});
})();
