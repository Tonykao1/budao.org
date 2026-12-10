(() => {
  const rooms = [
    ['地下星海', 'phase06-v2-hidden-sky.html'],
    ['天籁石林', 'phase07-singing-stones.html'],
    ['万物壁画', 'phase08-living-wall.html'],
    ['一寸光阴', 'phase09-secret-garden.html'],
    ['逐光', 'phase10-follow-the-light.html'],
    ['五维之窗', 'phase11-five-dimensions.html'],
    ['流萤之境', 'phase12-v4-living-flame.html']
  ];
  function mount(host) {
    const label = document.createElement('label');
    label.textContent = '选择一境 ';
    const select = document.createElement('select');
    const frame = document.createElement('iframe');
    const shell = host.closest('.grotto-wonder') || host;
    const toolbar = document.createElement('div');
    toolbar.className = 'grotto-room-toolbar';
    const toggle = document.createElement('button');
    const back = shell.querySelector('[data-grotto-wonder-return]');
    const note = document.createElement('span');
    note.setAttribute('role','status');
    const full = () => document.fullscreenElement || document.webkitFullscreenElement;
    function fullscreenLabel(){
      toggle.textContent = full() ? '退出全屏' : '全屏';
      toggle.setAttribute('aria-pressed',String(!!full()));
    }
    toggle.type='button';
    toggle.hidden=!(shell.requestFullscreen || shell.webkitRequestFullscreen);
    toggle.onclick=async ()=>{
      try {
        if(full()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        else await (shell.requestFullscreen || shell.webkitRequestFullscreen).call(shell);
      } catch { note.textContent='浏览器未允许系统全屏，已铺满当前窗口。' }
    };
    fullscreenLabel();
    document.addEventListener('fullscreenchange',fullscreenLabel);
    document.addEventListener('webkitfullscreenchange',fullscreenLabel);
    for(const [name,file] of rooms)select.add(new Option(name,file));
    function show(){
      frame.title=select.selectedOptions[0].text;
      frame.src='/api/pasture-auth?grotto='+encodeURIComponent(select.value);
    }
    frame.addEventListener('load',()=>{
      frame.contentDocument?.addEventListener('keydown',event=>{
        if(event.key==='Escape' && !full()){event.preventDefault();select.focus()}
      });
    });
    select.addEventListener('change',show);
    label.append(select);
    toolbar.append(label,toggle);
    if(back) toolbar.append(back);
    toolbar.append(note);
    host.classList.add('grotto-rooms');
    host.replaceChildren(toolbar,frame);
    shell.classList.add('grotto-rooms-open');
    show();
    return {destroy(){
      if(full()===shell)(document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(()=>{});
      document.removeEventListener('fullscreenchange',fullscreenLabel);
      document.removeEventListener('webkitfullscreenchange',fullscreenLabel);
      if(back)shell.append(back);
      host.replaceChildren();
      host.classList.remove('grotto-rooms');
      shell.classList.remove('grotto-rooms-open');
    }};
  }
  window.BudaoGrottoRooms={mount};
})();
