(()=>{'use strict';
const $=id=>document.getElementById(id),api='/api/pasture-auth?steward=1';
let page=1,selected=null,epoch=0,timer;
function el(tag,value){const node=document.createElement(tag);node.textContent=value;return node}
function clearSecret(){epoch++;clearTimeout(timer);$('email').textContent='';$('revealNotice').textContent='';$('revealForm').reset();selected=null}
$('reveal').addEventListener('close',clearSecret);
$('closeReveal').addEventListener('click',()=>$('reveal').close());
document.addEventListener('visibilitychange',()=>{if(document.hidden){$('reveal').close();clearSecret()}});
window.addEventListener('pagehide',()=>{clearSecret();$('dashboard').hidden=true;$('residents').replaceChildren();$('stats').replaceChildren()});
window.addEventListener('pageshow',e=>{if(e.persisted)load()});
async function load(){
 $('dashboard').hidden=true;$('residents').replaceChildren();$('stats').replaceChildren();$('subscriptionStatus').textContent='尚未开放订阅统计。';
 try{
  const r=await fetch(api+'&page='+page,{credentials:'same-origin',cache:'no-store'});
  const d=await r.json();
  if(r.status===403){$('notice').textContent='仅帐篷管家可访问。请返回帐篷登录。';return}
  if(!r.ok||!d.ok)throw Error('unavailable');
  $('notice').textContent='居民档案 · 北京时间 · 含管理员及可能的测试账户';
  for(const [key,label] of Object.entries({total:'累计居民',active:'正常账户',today:'今日新增',recent:'最近7天新增',sheep:'专属羊只',cards:'已激活步道卡'})){
   const box=el('div','');box.append(el('dt',label),el('dd',String(d.stats[key])));$('stats').append(box)
  }
  for(const row of d.residents){
   const item=el('article','');
   item.append(el('strong',row.emailMasked),el('p','注册：'+new Date(row.createdAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' · '+row.status),
    el('p','专属羊只：'+(row.hasSheep?'已创建':'未创建')+' · 步道卡：'+(row.cardActivated?'已激活':'未激活')));
   const btn=el('button','安全查阅邮箱');btn.type='button';btn.disabled=!d.revealEnabled;
   btn.addEventListener('click',()=>{clearSecret();selected=row.id;$('reveal').showModal()});item.append(btn);$('residents').append(item)
  }
  $('page').textContent='第 '+page+' 页';$('prev').disabled=page===1;$('next').disabled=page*d.pageSize>=d.stats.total;
  $('subscriptionStatus').textContent=d.subscriptions?.unavailable?'订阅统计暂不可用。':d.subscriptions?'已自愿订阅：'+d.subscriptions.subscribed+' 人':'尚未开放订阅统计。';
  $('dashboard').hidden=false;
 }catch(_){$('notice').textContent='牧场管家暂未启用或服务不可用。';}
}
$('prev').addEventListener('click',()=>{if(page>1){page--;load()}});
$('next').addEventListener('click',()=>{page++;load()});
$('revealForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!selected)return;
 const form=e.currentTarget,button=form.querySelector('[type=submit]'),id=selected,stamp=++epoch;
 const password=form.elements.password.value,purpose=form.elements.purpose.value;
 form.elements.password.value='';$('email').textContent='';$('revealNotice').textContent='正在验证……';button.disabled=true;
 try{
  const r=await fetch(api,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'revealEmail',userId:id,password,purpose})});
  const d=await r.json();if(stamp!==epoch||!$('reveal').open)return;
  if(!r.ok||!d.ok){$('revealNotice').textContent=r.status===401?'密码验证失败。':r.status===429?'尝试过多，请稍后再试。':'查阅未完成。';return}
  $('email').textContent=d.email;$('revealNotice').textContent='查阅已记录，30 秒后自动隐藏。';
  timer=setTimeout(()=>{$('email').textContent='';$('revealNotice').textContent='邮箱已隐藏。'},30000);
 }catch(_){if(stamp===epoch)$('revealNotice').textContent='查阅未完成。'}
 finally{button.disabled=false}
});
load();
})();