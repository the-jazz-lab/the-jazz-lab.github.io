'use strict';
const el=id=>document.getElementById(id);
const menu=el('menu');
menu.hidden=false;
document.documentElement.classList.add('js');
function toggle(open){
  menu.setAttribute('aria-expanded',String(open));
  el('nav').classList.toggle('open',open);
}
menu.onclick=()=>toggle(menu.getAttribute('aria-expanded')!=='true');
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && el('nav').classList.contains('open')){toggle(false);menu.focus()}
});
if(el('ranking')){
  function filterCharts(){
    let players=0, dateOrCityMatches=false;
    for(const row of el('ranking').rows){
      const credits=JSON.parse(row.dataset.sessions);
      const selected=credits.filter(c=>['year','location'].every(k=>!el(k).value||el(k).value===c[k]));
      if(selected.length)dateOrCityMatches=true;
      row.hidden=!selected.some(c=>!el('instrument').value||el('instrument').value===c.instrument);
      if(!row.hidden)players++;
    }
    el('players').textContent=players
      ? players+(players===1?' musician shown.':' musicians shown.')
      : el('instrument').value && dateOrCityMatches && (el('year').value || el('location').value)
        ? 'No matching credit here. Choose Any under Credited instrument to see musicians listed for that date or city.'
        : 'No matching credit here. Try fewer filters.';
  }
  el('rankfilter').hidden=false;
  el('rankfilter').onchange=filterCharts;
  window.addEventListener('pageshow',()=>setTimeout(filterCharts,0));
  filterCharts();
}
if(el('filters')){
  const {nodes,edges,credits,releases}=JSON.parse(el('data').textContent);
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const get=k=>byId.get(k);
  const rows=[...document.querySelectorAll('#results [data-id]')];
  const param=new URLSearchParams(location.search);
  function clean(s){return s.normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
  const touching=k=>edges.filter(e=>e.from===k||e.to===k);
  const terms=new Map(nodes.map(n=>[n.id,clean([n.start,n.end,n.name,n.albumTitle,...n.aliases,n.bio,...Object.values(n.ids),...touching(n.id).flatMap(e=>[e.relation,get(e.from).name,get(e.to).name])].join(' '))]));
  const related=(a,b)=>edges.some(e=>(e.from===a&&e.to===b)||(e.from===b&&e.to===a));
  function onInstrument(e,id){
    if(!id)return true;
    if(!get(id))return false;
    const role='played '+get(id).name.toLowerCase();
    return (e.to===id&&e.relation==='played')||e.relation===role+' on'||e.relation===role+' at';
  }
  const multi=['players','include','exclude'];
  function matchCredits(rows,f){
    if(!rows)return false;
    const people=new Set(rows.map(([person])=>person));
    const roles=new Set(rows.map(([,role])=>role));
    return f.players.every(p=>people.has(p)) &&
      (!f.include.length || (f.logic==='any'?f.include.some(i=>roles.has(i)):f.include.every(i=>roles.has(i)))) &&
      !f.exclude.some(i=>roles.has(i));
  }
  function hit(n,f){
    if(f.album && n.releaseKey!==f.album)return false;
    if(f.combined && !matchCredits(credits[n.id],f))return false;
    if(f.type && n.type!==f.type)return false;
    if(!clean(f.q).split(' ').every(w=>terms.get(n.id).includes(w)))return false;
    if(f.genre && !(n.id===f.genre||related(n.id,f.genre)))return false;
    const dated=y=>!(f.lo||f.hi)||(y!=null&&(!f.lo||y>=+f.lo)&&(!f.hi||y<=+f.hi));
    const cityMatches=n.city && n.city===form.elements.city.selectedOptions[0]?.textContent;
    if(credits[n.id] && dated(n.start) && ((!f.city && (f.artist||f.inst)) || (f.city && cityMatches))){
      const person=form.elements.artist.selectedOptions[0].textContent;
      const instrument=form.elements.inst.selectedOptions[0].textContent.toLowerCase();
      return credits[n.id].some(([p,i])=>(!f.artist||person===p)&&(!f.inst||instrument===i));
    }
    if(!f.city&&!f.artist&&!f.inst&&dated(n.type==='person'?null:n.start))return true;
    return touching(n.id).some(e=>{
      if(!dated(e.year)||f.city&&f.city!==e.place)return false;
      if(f.artist&&e.from!==f.artist&&e.to!==f.artist)return false;
      if(f.inst){
        if(n.type==='person'&&n.id!==e.from)return false;
        if(!onInstrument(e,f.inst))return false;
      }
      return true;
    });
  }
  const form=el('filters');
  form.hidden=false;
  for(const field of form.elements)if(field.name&&param.has(field.name)){
    if(field.type==='checkbox'){
      field.checked=param.getAll(field.name).includes(field.value);
      continue;
    }
    field.value=param.get(field.name);
    if(field.tagName==='SELECT'&&field.selectedIndex<0)field.selectedIndex=0;
  }
  function restore(){
    if(history.state?.filters){
      for(const [key,value] of Object.entries(history.state.filters)){
        if(multi.includes(key)){
          for(const field of form.querySelectorAll('input[name="'+key+'"]'))field.checked=value.includes(field.value);
        }else if(form.elements.namedItem(key))form.elements.namedItem(key).value=value;
      }
    }
    update();
  }
  function update(){
    const data=new FormData(form);
    const f=Object.fromEntries(data);
    for(const key of multi)f[key]=data.getAll(key);
    const selected=multi.reduce((n,key)=>n+f[key].length,0);
    el('chosen').textContent=selected?' · '+selected+' selected':'';
    f.combined=selected>0;
    const refined=['album','type','city','artist','inst','genre','lo','hi'].filter(k=>f[k]).length;
    el('refined').textContent=refined?' · '+refined+' active':'';
    if(f.combined)el('ensemble').open=true;
    if(refined)el('refine').open=true;
    try{history.replaceState({filters:f},'')}catch{}
    const reversed=f.lo&&f.hi&&+f.lo>+f.hi;
    const view=el('albumView')
    if(view.dataset.key!==(f.album||'')){
      view.dataset.key=f.album||''
      const release=releases[f.album]
      view.hidden=!release
      view.replaceChildren()
      if(release){
        const title=document.createElement('h2'),by=document.createElement('p'),play=document.createElement('a'),clear=document.createElement('button')
        title.textContent=release.title
        by.textContent=release.artist+' · Track titles may vary by edition or service.'
        play.className='fullAlbum'
        play.href=release.url
        play.textContent='Full album on '+(release.url.includes('spotify.com')?'Spotify':'YouTube')+' ↗'
        clear.type='button'
        clear.textContent='All albums'
        clear.onclick=()=>{el('album').value='';update();el('total').focus()}
        view.append(title,by,play,clear)
      }
      const list=el('results').querySelector('ul')
      const ordered=release?[...rows].sort((a,b)=>get(a.dataset.id).position-get(b.dataset.id).position):rows
      for(const row of ordered){
        const n=get(row.dataset.id)
        if(n.releaseKey)row.querySelector('small').textContent=release?'Track '+n.position:'Recording'
        list.append(row)
      }
    }
    let count=0;
    for(const row of rows){
      row.hidden=reversed||!hit(get(row.dataset.id),f);
      if(!row.hidden)count++;
    }
    const eventLink=el('eventSearch')
    if(eventLink){
      eventLink.hidden=!el('q').value.trim()
      eventLink.href='nearby.html?q='+encodeURIComponent(el('q').value.trim())
    }
    el('count').textContent=reversed?'Check dates':count+(count===1?' match':' matches');
    el('total').textContent=reversed?'Start the range with the earlier year.':count?count+' matching '+(count===1?'record':'records'):'No matches in this selection. Try fewer filters.';
  }
  form.oninput=update;
  form.onsubmit=e=>{e.preventDefault();update();el('total').focus()};
  form.onreset=()=>setTimeout(update,0);
  restore();
  window.addEventListener('pageshow',()=>setTimeout(restore,0));
  if(el('pair')){
    const pair=el('pair');
    pair.hidden=false;
    el('first').value='charlie-parker';
    el('second').value='dizzy-gillespie';
    el('role').value='piano';
    function anchor(k){const a=document.createElement('a');a.href=k+'.html';a.textContent=get(k).name;return a}
    const sessions=nodes.filter(n=>n.type==='session').sort((a,b)=>a.start-b.start);
    function roster(k){
      return edges.filter(e=>e.to===k&&get(e.from).type==='person'&&
        (e.relation==='recorded at'||/^played .+ at$/.test(e.relation)));
    }
    function compare(){
      const first=el('first').value,second=el('second').value,inst=el('role').value,d=el('matches');
      d.replaceChildren();
      if(!first||!second||first===second){d.textContent='Choose two different musicians.';return}
      for(const k of [first,second]){
        const p=document.createElement('p');p.append(anchor(k),' · ',get(k).bio);d.append(p);
      }
      const list=document.createElement('ul');
      for(const n of sessions){
        const people=roster(n.id);
        if(![first,second].every(k=>people.some(e=>e.from===k)))continue;
        const others=people.filter(e=>![first,second].includes(e.from)&&onInstrument(e,inst));
        if(!others.length)continue;
        const li=document.createElement('li');li.append(String(n.start),' · ',anchor(n.id),' — ');
        others.forEach((e,i)=>li.append(i?', ':'',anchor(e.from)));
        list.append(li);
      }
      d.append(list.children.length?list:'No shared session with another matching player in this selection.');
    }
    pair.onchange=compare;
    compare();
  }
}

if(el('discFilters')){
  const artist=el('discArtist'),term=el('discText')
  el('discFilters').hidden=false
  artist.value=new URLSearchParams(location.search).get('artist')||''
  if(artist.selectedIndex<0)artist.selectedIndex=0
  const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
  const sections=[...document.querySelectorAll('.discGroup')]
  function filterDiscs(){
    let count=0
    for(const group of sections){
      const name=group.dataset.artist
      let hits=0
      for(const li of group.querySelectorAll('li')){
        li.hidden=Boolean((artist.value&&artist.value!==name)||!norm(name+' '+li.querySelector('strong').textContent).includes(norm(term.value)))
        if(!li.hidden)hits++
      }
      group.hidden=!hits
      count+=hits
    }
    el('discCount').textContent=count+' matching artist and title '+(count===1?'entry':'entries')
  }
  artist.onchange=term.oninput=filterDiscs
  el('discClear').onclick=()=>{artist.value=term.value='';filterDiscs()}
  filterDiscs()
}
