(() => {
  const web = document.querySelector('.web');
  const svg = web.querySelector('svg');
  const menu = document.querySelector('#focus-player');
  const hubs = [...web.querySelectorAll('.hub')];
  const panels = [...document.querySelectorAll('.evidence section')];
  const peers = hubs.map(h => h.dataset.peers.split(' ').map(Number));
  let active;
  function layout() {
    const group = peers[active];
    const narrow = web.clientWidth < 600 || (group.length >= 9 && web.clientWidth < 800);
    const columns = narrow || group.length > 10;
    web.classList.toggle('long',columns);
    web.style.height = columns ? Math.max(450, Math.ceil(group.length/2)*134)+'px' : '';
    const points = new Map([[active,[50,50]]]);
    group.forEach((id,i) => {
      const angle = Math.PI*2*i/group.length - Math.PI/2;
      const side = i%2;
      const rows = Math.ceil((group.length-side)/2);
      const point = columns ?
        [side ? 83 : 17, (Math.floor(i/2)+.5)*100/rows - 1.5] :
        [50+39*Math.cos(angle),49+36*Math.sin(angle)];
      if (group.length === 1) {
        points.set(active,[27,48]);
        points.set(id,[73,48]);
      } else points.set(id,point);
    });
    svg.replaceChildren();
    for (const [id,[x,y]] of points) {
      const hub = hubs[id];
      hub.style.left = x + '%';
      hub.style.top = y + '%';
      for (const other of peers[id]) {
        if (!points.has(other) || other <= id) continue;
        const direct = id === active || other === active;
        if (!direct && columns) continue;
        const [u,v] = points.get(other);
        const line = document.createElementNS('http://www.w3.org/2000/svg','line');
        for (const [key,value] of Object.entries({x1:x,y1:y,x2:u,y2:v}))
          line.setAttribute(key,value+'%');
        if (direct) line.classList.add('linked');
        svg[direct ? 'append' : 'prepend'](line);
      }
    }
  }
  function show(id, focus) {
    active = id;
    menu.value = String(id);
    panels.forEach((panel,i) => panel.hidden = i !== id);
    document.querySelector('.evidence').scrollTop = 0;
    hubs.forEach((hub,i) => {
      hub.hidden = i !== id && !peers[id].includes(i);
      if (i === id) hub.setAttribute('aria-current','true');
      else hub.removeAttribute('aria-current');
    });
    layout();
    if (focus) hubs[id].focus({preventScroll:true});
  }
  function fromHash() {
    const id = hubs.findIndex(h => h.hash === location.hash);
    return id < 0 ? Number(web.dataset.start) : id;
  }
  function visit(id) {
    if (id !== active) history.pushState(null,'',hubs[id].hash);
    show(id,true);
    if (matchMedia('(max-width:1050px)').matches)
      web.scrollIntoView({block:'center'});
  }
  web.classList.add('ready');
  menu.parentElement.hidden = false;
  menu.onchange = () => { visit(Number(menu.value)); menu.focus({preventScroll:true}); };
  document.querySelector('.cx').addEventListener('click', event => {
    const a = event.target.closest('a[href^="#player-"]');
    if (!a || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    const id = hubs.findIndex(h => h.hash === a.hash);
    if (id === active) panels[id].focus();
    else visit(id);
  });
  window.addEventListener('popstate', () => show(fromHash(),false));
  show(fromHash(),false);
  new ResizeObserver(layout).observe(web);
})();
