(()=>{
 'use strict';
 const admin=new URLSearchParams(location.search).get('admin')==='1';
 const main=document.querySelector('main'),nav=document.querySelector('nav'),notice=document.querySelector('#notice');
 const kinds={news:'牧场来信',holiday:'节日贺卡',card:'圣诞贺卡',care:'个人关怀',walk:'步道邀请',growth:'成长纪念',future:'未来的自己',reply:'居民回信'};
 const folders={inbox:admin?'居民回信':'收件箱',unread:'未读',stars:'收藏',sent:'已寄出',pending:'待投递',drafts:'草稿'};
 let folder='inbox',page=0,busy=false,dirty=false;
 const date=s=>new Date(s).toLocaleString('zh-CN',{hour12:false,dateStyle:'medium',timeStyle:'short'});
 function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
 }
 async function api(action,data={}){
  const r=await fetch('/api/pasture-auth?mailbox='+(admin?'steward':'1'),{
   method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,action})
  });
  if(!r.ok)throw Error(({400:'请检查内容、收件人和投递时间。',401:'请先登录牧场。',403:'请使用有权限的账号登录。',404:'未找到这封信，请刷新。',409:'投递状态或收件人已变化，请刷新核对。',429:'操作较频繁，请稍后再试。'})[r.status]||'暂时无法处理，请稍后再试。');
  return r.json();
 }
 async function act(fn){
  if(busy)return;
  busy=true;notice.textContent='';
  document.body.setAttribute('aria-busy','true');
  try{await fn()}catch(e){
   notice.textContent=e.message||'网络暂时不可用，请重试。';
   if(!main.children.length)main.replaceChildren(button('重新取信',()=>list()));
   notice.scrollIntoView();
  }finally{busy=false;document.body.removeAttribute('aria-busy')}
 }
 function button(text,fn,cls){
  const n=el('button',text,cls);n.type='button';n.onclick=()=>act(fn);return n;
 }
 function leave(){
  if(dirty&&!confirm('尚未保存草稿，确定离开吗？'))return false;
  dirty=false;return true;
 }
 const close=document.querySelector('#close');
 if(admin){document.querySelector('h1').textContent='牧场信箱 · 管理';close.textContent='返回管理页'}
 close.onclick=()=>{
  if(busy||!leave())return;
  if(parent!==window)parent.postMessage('postbox-close',location.origin);
  else location.href=admin?'/pasture-steward.html':'/tonglu.html';
 };
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
 window.addEventListener('pagehide',()=>{main.replaceChildren();notice.textContent=''});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 function tabs(){
  nav.replaceChildren();
  for(const [key,name] of Object.entries(folders)){
   const n=button(name,()=>{if(leave())return list(key,0)});
   if(key===folder)n.setAttribute('aria-current','page');
   nav.append(n);
  }
  nav.append(button(admin?'写信':'写给未来',()=>{if(leave())return compose()},'primary'));
 }
 const incoming=()=>['inbox','stars','unread'].includes(folder);
 const address=r=>r.total>1?r.total+' 位居民':r.label?r.label+' · '+r.resident.slice(0,8):'';
 async function list(key=folder,p=page){
  const drafts=key==='drafts';
  const data=await api(drafts?'drafts':'list',{folder:key,page:p});
  if(!data.rows.length&&p)return list(key,p-1);
  folder=key;page=p;tabs();main.replaceChildren();
  if(!data.rows.length)main.append(el('p',({inbox:'信箱里还没有来信。',unread:'所有来信都读过了。',stars:'打开一封信，点收藏，便能在这里重读。',pending:'没有等待投递的信。',sent:'还没有寄出的信。',drafts:'暂无草稿。'})[folder],'blank'));
  for(const r of data.rows){
   const unread=incoming()&&!r.opened;
   const n=button('',()=>drafts?compose(r):detail(r),'row');
   const label=el('span');
   label.append(el(unread?'strong':'span',r.title||'未命名草稿'),el('small',[unread?'未读':'',kinds[r.kind],address(r)].filter(Boolean).join(' · ')));
   const dt=new Date(r.delivery||r.changed);
   n.append(el('span',r.starred?'★':unread?'✉':'◇'),label,el('time',dt.toLocaleDateString('zh-CN')));
   main.append(n);
  }
  if(p)main.append(button('上一页',()=>list(key,p-1)));
  if(data.more)main.append(button('下一页',()=>list(key,p+1)));
  main.append(button('刷新',()=>list()));
  scrollTo(0,0);
 }
 async function detail(r){
  if(incoming()&&!r.opened){await api('read',{id:r.id});r.opened=true}
  const paper=el('article'),bar=el('div',null,'bar');
  paper.append(el('span',kinds[r.kind],'stamp'),el('h2',r.title),el('time',date(r.delivery)+'　'+address(r)));
  if(r.kind==='card'){
   const img=el('img');img.alt='原野有光 · 冬日牧羊圣诞贺卡';img.src='/pasture-assets/christmas-2026.png';paper.append(img);
  }
  if(!r.body&&folder==='pending')paper.append(el('p','这封信已封存，投递后就可以拆开了。'));
  if(r.body)paper.append(el('p',r.body));
  if(r.kind==='walk'){
   const link=el('a','前往步道');link.href='/';link.target='_blank';link.rel='noopener';paper.append(link);
  }
  bar.append(button('返回列表',()=>list()));
  if(incoming()){
   bar.append(button(r.starred?'取消收藏':'☆ 收藏',async()=>{
    await api(r.starred?'unstar':'star',{id:r.id});r.starred=!r.starred;return detail(r);
   }),button('标为未读',async()=>{await api('unread',{id:r.id});return list()}));
   if(r.kind!=='future')bar.append(button(admin?'回复居民':'回信给牧场',()=>compose({
    kind:admin?'care':'reply',title:('回复 · '+r.title).slice(0,100),parent:r.id,recipients:admin?[r.resident]:[]
   }),'primary'));
  }
  if(folder==='pending')bar.append(button('取消投递',async()=>{
   if(confirm('取消这封信的全部待投递记录？')){await api('cancel',{id:r.id});await list()}
  }));
  main.replaceChildren(paper,bar);scrollTo(0,0);
 }
 async function compose(d={}){
  const people=admin?(await api('directory')).rows:[];
  const form=el('form'),id=d.id||crypto.randomUUID();

  function input(name,tag,value){
   const label=el('label',name),n=el(tag);n.value=value||'';label.append(n);form.append(label);return n;
  }
  const kind=input('信件类型','select');
  for(const key of d.parent?[d.kind]:admin?['news','holiday','care','walk','growth']:['future'])kind.add(new Option(kinds[key],key));
  if(d.kind)kind.value=d.kind;
  const boxes=[];
  if(admin){
   const set=el('fieldset');set.append(el('legend','选择收件居民'));
   if(!d.parent)set.append(button('全选',()=>select(true)),button('清空',()=>select(false)));
   function select(value){boxes.forEach(n=>n.checked=value);dirty=true}
   for(const p of people){
    if(d.parent&&p.id!==d.recipients[0])continue;
    const label=el('label'),n=el('input');n.type='checkbox';n.value=p.id;
    n.checked=!!d.recipients?.includes(p.id);n.disabled=!!d.parent;
    boxes.push(n);label.append(n,' '+p.label+' · '+p.id.slice(0,8));set.append(label);
   }
   form.append(set,el('small','个人关怀和成长纪念每次只发给一位居民。'));
  }else form.append(el('small',d.parent?'只有牧场管理人会收到这封回信。':'信件封存后，到约定时间才能再次打开。'));
  const title=input('主题','input',d.title),body=input('正文','textarea',d.body);
  title.maxLength=100;body.maxLength=5000;body.rows=7;
  let time;
  if(kind.value!=='reply'){
   time=input('投递时间 · '+Intl.DateTimeFormat().resolvedOptions().timeZone+(admin?'（留空即刻投递）':''),'input');
   time.type='datetime-local';
   if(d.at){const dt=new Date(d.at);time.value=new Date(+dt-dt.getTimezoneOffset()*60000).toISOString().slice(0,16)}
  }
  const data=()=>({id,parent:d.parent,kind:kind.value,title:title.value.trim(),body:body.value.trim(),
    recipients:boxes.filter(n=>n.checked).map(n=>n.value),at:time?.value?new Date(time.value).toISOString():''});
  form.oninput=()=>{dirty=true};form.onsubmit=e=>e.preventDefault();
  const bar=el('div',null,'bar');
  bar.append(button('存草稿',async()=>{await api('draft',data());dirty=false;await list('drafts',0)}),
   button('预览',()=>{
    const b=data();
    if(!b.title||!b.body)throw Error('请写好主题和正文。');
    if((b.kind==='future'&&!b.at)||(b.at&&Date.parse(b.at)<=Date.now()))throw Error('请选择未来的投递时间。');
    if(admin&&(!b.recipients.length||(['care','growth'].includes(b.kind)&&b.recipients.length!==1)))throw Error('请核对收件人数。');
    const preview=el('article');
    preview.append(el('span',kinds[b.kind],'stamp'),el('h2',b.title),el('p',b.body),
     el('p',admin?'共 '+b.recipients.length+' 人 · '+boxes.filter(n=>n.checked).map(n=>n.parentElement.textContent).join('、'):b.parent?'寄给牧场管理人':'寄给自己'),
     el('p',(b.at?date(b.at):'立即投递')+' · 仅站内信'));
    main.replaceChildren(preview,button('返回修改',()=>main.replaceChildren(form)),button(b.at?'确认定时投递':'确认寄出',async()=>{
     const receipt=await api('send',b);
     dirty=false;main.replaceChildren();
     await list(b.at?'pending':'sent',0);notice.textContent=(receipt.duplicate?'已处理，未重复投递':b.at?'已安排投递':'已寄出')+' · '+receipt.total+' 封';
    },'primary'));scrollTo(0,0);
   },'primary'));
  if(d.id)bar.append(button('删除草稿',async()=>{
   if(confirm('永久删除此草稿？')){await api('discard',{id});dirty=false;await list('drafts',0)}
  }));
  form.append(bar);main.replaceChildren(form);scrollTo(0,0);
 }
 tabs();act(()=>list());
})();
