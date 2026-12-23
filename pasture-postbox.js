(()=>{
 'use strict';
 const btn=document.getElementById('mailBtn');
 if(!btn)return;
 const label=Array.from(btn.childNodes).find(n=>n.nodeType===3&&n.textContent.includes('信箱'));
 let modal,timer;
 function open(){
  if(modal)return;
  const d=document.createElement('dialog'),frame=document.createElement('iframe');
  modal=d;
  d.style.cssText='width:min(720px,96vw);height:min(800px,94dvh);padding:0;border:2px solid #514a34;background:#faf6e9;box-shadow:0 12px 64px #17281bbb;border-radius:12px;margin:auto';
  d.setAttribute('aria-label','牧场信箱');
  frame.style.cssText='border:0;width:100%;height:100%;display:block';
  frame.title='牧场信箱';frame.src='/pasture-mailbox.html';
  const receive=e=>{
   if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data==='postbox-close')d.close();
  };
  window.addEventListener('message',receive);
  d.oncancel=e=>{e.preventDefault();frame.contentDocument?.querySelector('#close')?.click()};
  d.onclose=()=>{window.removeEventListener('message',receive);d.remove();modal=null;btn.focus();refresh()};
  d.append(frame);document.body.append(d);d.showModal();
 }
 async function refresh(){
  if(document.hidden||modal)return;
  try{
   const r=await fetch('/api/pasture-auth?mailbox=1',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"count"}',cache:'no-store'});
   const n=r.ok?(await r.json()).unread:0;
   if(label)label.textContent=n?'信箱 · '+n:'信箱';
   btn.title=n?'有 '+n+' 封未读来信':'牧场信箱';
   btn.setAttribute('aria-label',btn.title);
   btn.querySelector('svg').style.transform=n?'translateY(-3px) rotate(-8deg)':'';
   btn.querySelector('rect').setAttribute('fill',n?'#ffc56a':'#dceafb');
  }catch{}
 }
 function mount(){
  btn.classList.remove('pasture-feature-locked');btn.removeAttribute('aria-disabled');
  btn.setAttribute('role','button');btn.tabIndex=0;btn.onclick=open;
  btn.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}};
  if(!timer){
   timer=setInterval(refresh,120000);
   document.addEventListener('visibilitychange',refresh);
   window.addEventListener('pagehide',()=>modal?.close());
  }
  return refresh();
 }
 window.BudaoMailbox={mount};
})();
