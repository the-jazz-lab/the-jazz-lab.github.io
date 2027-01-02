(() => {
  const web = document.querySelector('.web');
  const svg = web.querySelector('svg');
  const menu = document.querySelector('#focus-player');
  const hubs = [...web.querySelectorAll('.hub')];
  const panels = [...document.querySelectorAll('.evidence section')];
  const peers = hubs.map(h => h.dataset.peers.split(' ').map(Number));
  let active;
  const tabs = [...document.querySelectorAll('.views button')];
  const time = document.querySelector('#time-panel');
  const plot = time.querySelector('.plot');
  const rows = [...plot.querySelectorAll('.moment')];
  const byId = new Map(rows.map(r => [+r.dataset.id,r]));
  const jump = time.querySelector('#jump');
  const direct = time.querySelector('#direct');
  const scroller = plot.parentElement;
  function center(row) {
    scroller.scrollTop = row.offsetTop + (row.offsetHeight-scroller.clientHeight)/2;
  }
  function draw() {
    if (time.hidden) return;
    const arcs = plot.querySelector('svg');
    const width = arcs.clientWidth;
    const lines = [], highlighted = [];
    const middle = row => row.offsetTop + row.offsetHeight/2;
    for (const row of rows) {
      const id = +row.dataset.id;
      if (row.hidden) continue;
      for (const other of peers[id]) {
        if (other <= id || byId.get(other).hidden) continue;
        const y = middle(row), z = middle(byId.get(other));
        const reach = width*1.29*(1-Math.exp(-Math.abs(y-z)/440)) + 7;
        const path = document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d','M 0 '+y+' C '+reach+' '+y+' '+reach+' '+z+' 0 '+z);
        if (id === active || other === active) {
          path.classList.add('linked');
          highlighted.push(path);
        } else lines.push(path);
      }
    }
    arcs.replaceChildren(...lines,...highlighted);
  }
  function refresh() {
    if (time.hidden) return;
    const years = new Set();
    for (const row of rows) {
      const id = +row.dataset.id;
      const partner = peers[active].includes(id);
      row.hidden = direct.checked && id !== active && !partner;
      row.classList.toggle('partner',partner);
      row.setAttribute('aria-pressed',String(id === active));
      if (!row.hidden) {
        row.classList.toggle('first',!years.has(row.dataset.year));
        years.add(row.dataset.year);
      }
    }
    jump.replaceChildren(new Option('Year…',''),...[...years].map(y => new Option(+y ? y : 'Unknown',y)));
    const row = byId.get(active);
    const count = +row.dataset.count;
    panels[active].querySelector('.peak').textContent = count ?
      row.firstElementChild.textContent+' · '+count+' partner'+(count===1?'':'s')+' that year' : 'Year unknown';
    draw();
    center(row);
  }
  function switchView(index) {
    time.hidden = !index;
    web.hidden = !!index;
    document.querySelector('#map-info').hidden = !!index;
    document.querySelector('#time-info').hidden = !index;
    document.querySelectorAll('.peak').forEach(p => p.hidden = !index);
    tabs.forEach((tab,i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute('aria-selected',String(i === index));
    });
    if (index) refresh();
    else layout();
  }
  tabs[0].parentElement.hidden = false;
  tabs.forEach((tab,i) => {
    tab.onclick = () => switchView(i);
    tab.onkeydown = event => {
      const dest = {ArrowLeft:1-i,ArrowRight:1-i,Home:0,End:1}[event.key];
      if (dest === undefined) return;
      event.preventDefault();
      tabs[dest].focus();
      switchView(dest);
    };
  });
  jump.onchange = () => {
    const row = rows.find(r => !r.hidden && r.dataset.year === jump.value);
    if (row) {
      scroller.scrollTop = row.offsetTop;
      row.focus({preventScroll:true});
    }
    jump.value = '';
  };
  direct.onchange = refresh;
  rows.forEach(row => row.onclick = () => visit(+row.dataset.id,false));
  time.querySelector('#credits').onclick = () => panels[active].focus();
  new ResizeObserver(draw).observe(plot);
  function layout() {
    if (web.hidden) return;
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
    refresh();
    if (focus) (time.hidden ? hubs[id] : byId.get(id)).focus({preventScroll:true});
  }
  function fromHash() {
    const id = hubs.findIndex(h => h.hash === location.hash);
    return id < 0 ? Number(web.dataset.start) : id;
  }
  function visit(id,focus=true) {
    if (id !== active) history.pushState(null,'',hubs[id].hash);
    show(id,focus);
    if (focus && matchMedia('(max-width:1050px)').matches)
      (time.hidden ? web : time).scrollIntoView({block:'center'});
  }
  web.classList.add('ready');
  menu.parentElement.hidden = false;
  menu.onchange = () => { visit(Number(menu.value),false); };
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
