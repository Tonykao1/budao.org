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

    const select = document.createElement('select');
    let frame;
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
    const snapshots = new Map();
    select.setAttribute('aria-label','选择一境');
    const makeButton = (title, run) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = title;
      button.onclick = run;
      return button;
    };
    const previous = makeButton('‹', () => step(-1));
    const next = makeButton('›', () => step(1));
    previous.setAttribute('aria-label','上一境');
    next.setAttribute('aria-label','下一境');
    const collapse = makeButton('隐去菜单', () => setQuiet(true));
    const reveal = makeButton('☰', () => setQuiet(false));
    reveal.className = 'grotto-reveal';
    reveal.setAttribute('aria-label','显示菜单');
    reveal.hidden = true;
    const retry = makeButton('重新进入', show);
    retry.hidden = true;
    function setQuiet(quiet) {
      toolbar.hidden = quiet;
      reveal.hidden = !quiet;
      host.classList.toggle('quiet', quiet);
      frame?.contentDocument?.body?.classList.toggle('quiet', quiet);
      (quiet ? reveal : select).focus({preventScroll:true});
    }
    function step(direction) {
      select.selectedIndex = (select.selectedIndex + direction + rooms.length) % rooms.length;
      show();
    }
    function key(event) {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape' && !full()) {
        event.preventDefault();
        if (toolbar.hidden) setQuiet(false);
        else back?.click();
      } else if (event.altKey && ['ArrowRight','ArrowLeft'].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        step(event.key === 'ArrowRight' ? 1 : -1);
      }
    }
    function show() {
      if (frame) {
        const state = frame.contentWindow?.saveGrotto?.();
        if (state) snapshots.set(frame.title, structuredClone(state));
        frame.remove();
      }
      const current = document.createElement('iframe');
      frame = current;
      current.title = select.selectedOptions[0].text;
      current.resumeGrotto = snapshots.get(current.title);
      current.style.visibility = 'hidden';
      retry.hidden = true;
      note.textContent = '正在进入' + current.title + '…';
      shell.setAttribute('aria-label',current.title);
      current.addEventListener('load', () => {
        if (current !== frame || !current.isConnected) return;
        const doc = current.contentDocument;
        if (!doc?.querySelector('canvas')) {
          note.textContent = '暂时无法进入，请检查网络和居民登录状态。';
          retry.hidden = false;
          if (toolbar.hidden) setQuiet(false);
          return;
        }
        note.textContent = '';
        doc.body.classList.toggle('quiet',toolbar.hidden);
        doc.addEventListener('keydown',event=>{if(event.altKey)key(event)},true);
        doc.addEventListener('keydown',key);
        current.style.visibility = 'visible';
      });
      current.src = '/api/pasture-auth?grotto=' + encodeURIComponent(select.value);
      host.append(current);
    }
    select.addEventListener('change',show);
    label.append(select);
    toolbar.append(previous,label,next,collapse,toggle);
    if (back) toolbar.append(back);
    toolbar.append(note,retry);
    host.classList.add('grotto-rooms');
    host.replaceChildren(toolbar,reveal);
    host.addEventListener('keydown',key);
    shell.classList.add('grotto-rooms-open');
    show();
    return {destroy(){
      if(full()===shell)(document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(()=>{});
      document.removeEventListener('fullscreenchange',fullscreenLabel);
      document.removeEventListener('webkitfullscreenchange',fullscreenLabel);
      host.removeEventListener('keydown',key);
      if(back)shell.append(back);
      host.replaceChildren();
      snapshots.clear();
      host.classList.remove('grotto-rooms','quiet');
      shell.classList.remove('grotto-rooms-open');
    }};
  }
  window.BudaoGrottoRooms={mount};
})();
