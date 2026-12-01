(()=>{'use strict';
const $=id=>document.getElementById(id),api='/api/pasture-auth?steward=1';
let page=1,selected=null,epoch=0,timer,loadEpoch=0;
const viewPages={subscriber:1,audit:1,letter:1},viewEpoch={subscriber:0,audit:0,letter:0};
function el(tag,value){const node=document.createElement(tag);node.textContent=value;return node}
function clearSecret(){epoch++;clearTimeout(timer);$('email').textContent='';$('revealNotice').textContent='';$('revealForm').reset();selected=null}
$('reveal').addEventListener('close',clearSecret);
$('closeReveal').addEventListener('click',()=>$('reveal').close());
document.addEventListener('visibilitychange',()=>{if(document.hidden){$('reveal').close();clearSecret()}});
window.addEventListener('pagehide',()=>{loadEpoch++;clearSecret();clearViews();$('dashboard').hidden=true;$('residents').replaceChildren();$('stats').replaceChildren()});
window.addEventListener('pageshow',e=>{if(e.persisted)load()});
function clearViews(){$('letterStatus').textContent='';for(const k of ['subscriber','audit','letter']){viewEpoch[k]++;$(k+'Section').hidden=true;$(k+'List').replaceChildren();$(k+'Pager').hidden=true;viewPages[k]=1;}}
async function load(){
 const stamp=++loadEpoch;clearViews();$('dashboard').hidden=true;$('residents').replaceChildren();$('stats').replaceChildren();$('subscriptionStatus').textContent='尚未开放订阅统计。';
 try{
  const r=await fetch(api+'&page='+page,{credentials:'same-origin',cache:'no-store'});
  const d=await r.json();if(stamp!==loadEpoch)return;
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
  $('subscriberSection').hidden=false;$('auditSection').hidden=false;$('letterSection').hidden=false;$('dashboard').hidden=false;
 }catch(_){if(stamp===loadEpoch)$('notice').textContent='牧场管家暂未启用或服务不可用。';}
}
$('prev').addEventListener('click',()=>{if(page>1){page--;load()}});
$('next').addEventListener('click',()=>{page++;load()});
$('revealForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!selected)return;
 const form=e.currentTarget,button=form.querySelector('[type=submit]'),id=selected,stamp=++epoch;
 clearTimeout(timer);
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
async function loadView(k){
 const stamp=++viewEpoch[k], current=viewPages[k],list=$(k+'List'),pager=$(k+'Pager');
 list.replaceChildren();pager.hidden=true;list.append(el('p','正在读取……'));
 try{
  const r=await fetch(api+'&view='+({subscriber:'subscribers',audit:'audit',letter:'letters'}[k])+'&page='+current,{credentials:'same-origin',cache:'no-store'}),d=await r.json();
  if(stamp!==viewEpoch[k])return;
  if(!r.ok||!d.ok)throw Error('unavailable');
  const rows=k==='subscriber'?d.subscribers:k==='letter'?d.letters:d.events;
  if(k==='letter'){$('letterStatus').textContent=(d.deliveryEnabled?'发送已开启':'真实发送关闭')+' · 待发 '+d.summary.queued+' · 已接受 '+d.summary.accepted+' · 收件服务器确认 '+d.summary.delivered+' · 异常 '+(d.summary.failed+d.summary.uncertain); }
  list.replaceChildren();
  if(!rows.length)list.append(el('p','暂无记录。'));
  for(const row of rows){
   const item=el('article',''),date=new Date(k==='subscriber'?row.subscribedAt:row.createdAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'});
   if(k==='subscriber')item.append(el('strong',row.emailMasked),el('p','授权时间：'+date));
   else if(k==='letter'){
    const status={QUEUED:'待发',CLAIMED:'处理中',SENT:'服务商已接受',UNCERTAIN:'状态不确定',CANCELLED:'取消'}[row.state]||'未知';
    const delivery={delivered:'收件服务器确认',bounced:'退信',failed:'失败',complained:'投诉',suppressed:'拦截',canceled:'取消',delivery_delayed:'延迟'}[row.providerEvent]||'未确认';
    item.append(el('strong',row.emailMasked),el('p',status+' · '+delivery+' · '+(row.locale||'待确定语言')),el('p','预约：'+date),el('p','提交：'+(row.sentAt?new Date(row.sentAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—')));
   }
   else item.append(el('strong',row.purpose==='account_support'?'账户服务':'账户安全核查'),el('p','时间：'+date),el('p','操作员：'+row.operatorId),el('p','居民标识：'+row.residentId),el('p','操作：查阅邮箱'));
   list.append(item);
  }
  $(k+'Page').textContent='第 '+current+' 页';$(k+'Prev').disabled=current<=1;$(k+'Next').disabled=!d.hasNext;pager.hidden=false;
 }catch(_){if(stamp===viewEpoch[k]){list.replaceChildren(el('p','暂不可用，未读取任何记录。'));}}
}
for(const k of ['subscriber','audit','letter']){
 $(({subscriber:'loadSubscribers',audit:'loadAudit',letter:'loadLetters'}[k])).onclick=()=>{viewPages[k]=1;loadView(k)};
 $(k+'Prev').onclick=()=>{if(viewPages[k]>1){viewPages[k]--;loadView(k)}};
 $(k+'Next').onclick=()=>{viewPages[k]++;loadView(k)};
}
load();
})();