(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const form=document.querySelector('form');
 const fmt=s=>new Date(s).toLocaleString('zh-CN',{hour12:false});
 if(self!==top){document.body.replaceChildren();return}
 if(new URLSearchParams(location.search).has('mobile'))$('back').href=$('login').href='/mobile-tent.html';
 let busy=false,requestOnly=false;
 function message(text){
  $('status').textContent=text;
  if(text)$('status').focus();
 }
 function end(text){
  form.reset();$('panel').hidden=true;$('login').hidden=false;
  $('devices').replaceChildren();$('number').textContent='';$('identity').textContent='';
  message(text);
 }
 const reasons={
  login_again:'请重新登录帐篷，再进入「账号与安全」。',
  wrong_current:'当前密码不正确。请核对后重试。',
  password_policy:'请选择不同于当前密码的新密码，至少 15 个字符。',
  limited:'尝试次数较多，请等 15 分钟再试。',
  approval_needed:'尚未完成确认或请求已过期。请刷新确认结果。',
  steward_only:'目前仅向牧场管家开放。',
  production_only:'请从正式站登录帐篷。'
 };
 async function send(action,fields={}){
  const r=await fetch('/api/auth/session',{method:'POST',headers:{'Content-Type':'application/json'},
   cache:'no-store',credentials:'same-origin',body:JSON.stringify({action,...fields})});
  const data=await r.json();
  if(!r.ok||!data.ok)throw Object.assign(Error(),{reason:data.reason});
  return data;
 }
 async function run(fn){
  if(busy)return;
  busy=true;message('');
  const buttons=document.querySelectorAll('button');
  buttons.forEach(n=>n.disabled=true);
  try{await fn()}catch(e){
   const reason=e.reason;
   if(['login_again','production_only','steward_only'].includes(reason))end(reasons[reason]);
   else message(reasons[reason]||'无法确认操作结果，请刷新或重新登录后核对。');
  }finally{busy=false;buttons.forEach(n=>n.disabled=false)}
 }
 async function load(){
  const data=await send('overview');
  $('identity').textContent=data.username+'　·　牧场管家';
  $('panel').hidden=false;$('login').hidden=true;
  $('changed').textContent=data.changed?'上次修改于 '+fmt(data.changed):'首次修改后，请只使用新密码登录。';
  const a=data.approval;
  requestOnly=data.gate&&!a?.ready;
  $('proof').hidden=!requestOnly;$('newFields').hidden=requestOnly;
  $('next').disabled=$('repeat').disabled=requestOnly;
  form.hidden=!!(requestOnly&&a);
  $('save').textContent=requestOnly?'申请首次确认':'保存新密码';
  $('refresh').hidden=!a;
  $('number').textContent='';
  if(requestOnly){
   $('proofText').textContent=a?
   '请仅将下面的申请编号交给站点所有者核对。请勿提供密码。保持此页面，确认后点击下方按钮。有效至 '+fmt(a.expires_at):
   '旧配置中存在共用登录凭证。请先输入当前密码申请确认。确认只对本次登录有效。';
   if(a)$('number').textContent=a.id;
  }
  $('devices').replaceChildren();
  for(const d of data.devices){
   const li=document.createElement('li'),info=document.createElement('small');
   li.textContent=d.device+(d.current?'　·　当前登录':'');
   info.textContent='登录于 '+fmt(d.issued_at)+'　到期于 '+fmt(d.expires_at);
   li.append(info);$('devices').append(li);
  }
 }
 form.onsubmit=e=>{
  e.preventDefault();
  run(async()=>{
   const current=$('current').value,next=$('next').value;
   if(requestOnly){
    await send('request',{current});form.reset();await load();return;
   }
   if(next!==$('repeat').value){message('两次输入的新密码不一致。');return}
   if(next===current||next.trim().length<15){message(reasons.password_policy);return}
   if(!confirm('修改后将退出这个账号的所有登录，包括本机。确定保存吗？'))return;
   await send('change',{current,next});
   end('密码已修改，所有设备已退出。请使用新密码登录。');
  });
 };
 $('others').onclick=()=>run(async()=>{
  if(!confirm('保留本次登录，退出此账号的其他所有登录？'))return;
  await send('others');await load();message('其他登录均已退出。');
 });
 $('refresh').onclick=()=>run(load);
 window.addEventListener('pagehide',()=>{form.reset();$('panel').hidden=true;$('number').textContent=''});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 run(load);
})();
