(()=>{
 const btn=document.getElementById('grassBookBtn');
 if(!btn)return;
 btn.classList.remove('pasture-feature-locked');
 btn.removeAttribute('aria-disabled');btn.setAttribute('role','button');btn.tabIndex=0;
 btn.title='我的牧草 · 本机保存';
 let dialog;
 btn.onclick=()=>{
  if(dialog)return;
  dialog=document.createElement('dialog');
  dialog.style.cssText='background:#18332b;border:0;margin:0;padding:0;width:100vw;height:100dvh;max-width:none;max-height:none;overflow:hidden';
  dialog.setAttribute('aria-label','我的牧草');
  dialog.innerHTML='<iframe title="我的牧草" allow="microphone \'self\'" src="/grass/index.html" style="border:0;width:100%;height:100%;display:block"></iframe>';
  dialog.oncancel=e=>{e.preventDefault();dialog.firstChild.contentDocument?.getElementById('back')?.click()};
  dialog.onclose=()=>{dialog.remove();dialog=null;btn.focus()};
  document.body.append(dialog);dialog.showModal();
 };
 btn.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();btn.click()}};
 addEventListener('message',e=>{if(dialog&&e.origin===location.origin&&e.source===dialog.firstChild.contentWindow&&e.data==='grass-close')dialog.close()});
})();
