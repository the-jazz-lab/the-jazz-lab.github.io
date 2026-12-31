(() => {
  const hubs = [...document.querySelectorAll('.hub')];
  const panels = document.querySelectorAll('.evidence section');
  const clear = document.getElementById('clear-map');
  let current;
  function select(id, all = false) {
    if (current !== id) document.querySelector('.evidence').scrollTop = 0;
    current = id;
    hubs.forEach(hub => {
      if (id === hub.dataset.id) hub.setAttribute('aria-current', 'true');
      else hub.removeAttribute('aria-current');
    });
    document.querySelectorAll('.web path').forEach(line => {
      const active = !all && line.dataset.pair.split(' ').includes(id);
      line.classList.toggle('linked', active);
      line.classList.toggle('muted', !all && !active);
    });
    panels.forEach(panel => panel.hidden = panel.id !== 'player-' + id);
    clear.hidden = false;
    clear.textContent = all ? 'Highlight player' : 'Show all lines';
    clear.setAttribute('aria-pressed', String(all));
  }
  hubs.forEach(hub => hub.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    select(hub.dataset.id);
    if (matchMedia('(max-width:1050px)').matches) {
      document.querySelector(hub.hash).focus({preventScroll:true});
      document.querySelector('.evidence').scrollIntoView({block:'nearest'});
    }
  }));
  clear.onclick = () => select(current, clear.getAttribute('aria-pressed') !== 'true');
  select(hubs.find(hub => hub.hash === location.hash)?.dataset.id ?? '3');
})();
