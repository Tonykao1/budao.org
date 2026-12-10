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
    frame.style.cssText = 'display:block;width:100%;height:min(68dvh,720px);border:0;background:#080f19';
    for (const [name, file] of rooms) select.add(new Option(name, file));
    function onKey(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      select.focus();
    }
    function attachKeyboard() {
      frame.contentDocument?.addEventListener('keydown', onKey);
    }
    function show() {
      frame.title = select.selectedOptions[0].text;
      frame.src = '/grotto-r2/' + select.value;
    }
    label.append(select);
    frame.addEventListener('load', attachKeyboard);
    select.addEventListener('change', show);
    show();
    host.replaceChildren(label, frame);
    return {destroy() {
      frame.removeEventListener('load', attachKeyboard);
      frame.remove();
      label.remove();
    }};
  }
  window.BudaoGrottoRooms = {mount};
  const preview = document.getElementById('review-rooms');
  if (preview) mount(preview);
})();
