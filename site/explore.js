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
// Detach unavailable options so native menus and assistive technology agree.
// Keep chosen values removable, including when a typed search has no matches.
function choices(select) {
  const pool=[...select.options];
  return values=>{
    const current=select.value;
    const shown=pool.filter(o=>!o.value||o.value===current||values.has(o.value));
    if(shown.length!==select.length||shown.some((o,i)=>select.options[i]!==o)){
      select.replaceChildren(...shown);
      select.value=current;
    }
  };
}
if(el('ranking')){
  const ids=['year','location','instrument'];
  const filter=Object.fromEntries(ids.map(k=>[k,choices(el(k))]));
  const entries=[...el('ranking').rows].map(row=>[row,JSON.parse(row.dataset.sessions)]);
  function filterCharts(){
    const possible=Object.fromEntries(ids.map(k=>[k,new Set()]));
    let players=0;
    for(const [row,credits] of entries){
      let match=false;
      for(const c of credits){
        const failed=ids.filter(k=>el(k).value&&el(k).value!==c[k]);
        if(!failed.length)match=true;
        for(const k of !failed.length?ids:failed.length===1?failed:[])possible[k].add(c[k]);
      }
      row.hidden=!match;
      if(match)players++;
    }
    for(const k of ids)filter[k](possible[k]);
    el('players').textContent=players
      ? players+(players===1?' musician shown.':' musicians shown.')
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
  const form=el('filters');
  const multi=['players','include','exclude'];
  const singles=['type','genre','album','city','artist'];
  const boxes=Object.fromEntries(multi.map(k=>[k,[...form.querySelectorAll('input[name="'+k+'"]')]]));
  const menus=Object.fromEntries(singles.map(k=>[k,choices(el(k))]));
  const lookup=k=>new Map([...el(k).options].slice(1).map(o=>[o.textContent,o.value]));
  const people=lookup('artist'),cities=lookup('city');
  const suggestions=[...el('suggest').options];
  const links=new Map(nodes.map(n=>[n.id,[]]));
  for(const e of edges){links.get(e.from).push(e);links.get(e.to).push(e)}
  const touching=k=>links.get(k);
  const tags=n=>[...new Set([...(n.genres||[]),...(n.albumGenres||[])])];
  const terms=new Map(nodes.map(n=>[n.id,clean([
    n.start,n.end,n.name,n.albumTitle,...n.aliases,n.bio,...Object.values(n.ids),
    ...tags(n).flatMap(key=>[get(key).name,...get(key).aliases]),
    ...touching(n.id).filter(e=>n.type!=='work'||e.relation!=='interprets')
      .flatMap(e=>[e.relation,get(e.from).name,get(e.to).name])
  ].join(' '))]));
  // A composition gets a separate searchable row per interpretation. Neither
  // the credits nor the date, city or genre can cross between performances.
  const facts=[];
  function performance(n,t){
    const roster=credits[t.id];
    const roles=new Set(),players=new Set(),artists=new Set();
    for(const [p,i] of roster){
      if(i)roles.add(i);
      players.add(p);
      artists.add(people.get(p));
    }
    const city=cities.get(t.city)||touching(t.id).find(e=>e.place)?.place;
    facts.push({n,t,year:t.start,city,roster,roles,players,artists,
      styles:tags(t),words:terms.get(n.id)+' '+terms.get(t.id)});
  }
  for(const row of rows){
    const n=get(row.dataset.id);
    if(n.type==='recording'){performance(n,n);continue}
    const base={n,year:n.type==='person'?null:n.start,styles:tags(n),words:terms.get(n.id),artists:new Set()};
    facts.push(base);
    for(const e of touching(n.id)){
      if(n.type==='work'&&e.relation==='interprets'&&credits[e.from]){
        performance(n,get(e.from));continue;
      }
      const artists=new Set([e.from,e.to].filter(k=>get(k).type==='person'));
      facts.push({...base,year:e.year,city:e.place,artists});
    }
  }
  function dateOptions(key,values){
    const list=el(key+'Years');
    const years=[...values].sort((a,b)=>a-b);
    if(list.dataset.years===years.join())return;
    list.dataset.years=years.join();
    list.replaceChildren(...years.map(y=>new Option(String(y),String(y))));
  }
  function apply(f){
    const available=Object.fromEntries([...singles,...multi,'lo','hi','q'].map(k=>[k,new Set()]));
    const words=clean(f.q).split(' ');
    const matched=new Map(),excluded=new Map();
    const any=f.logic==='any';
    let canExclude=0;
    for(const x of facts){
      const {n,t,roster,roles,artists,players,year,city,styles}=x;
      // Album view lists positions only. Explicit work search can also scope
      // an interpretation to that edition without adding a phantom track.
      const album=t?.releaseKey;
      const subject=!t||n===t||f.type==='work'||(!f.album&&(f.include.length||f.exclude.length));
      const playerTest=!f.players.length||f.players.every(p=>players?.has(p));
      const hasCredits=Boolean(roster?.length);
      const excludeTest=!f.exclude.length||(hasCredits&&f.exclude.every(i=>!roles.has(i)));
      const includeTest=!f.include.length||(hasCredits&&(any?
        f.include.some(i=>roles.has(i)):f.include.every(i=>roles.has(i))));
      const applies=p=>!f.include.length||roster?.some(([name,i])=>people.get(name)===p&&f.include.includes(i));
      const qualified=!f.artist||artists.has(f.artist);
      const personTest=qualified&&(!f.artist||applies(f.artist));
      const qTest=words.every(w=>x.words.includes(w));
      const datesOK=(!f.lo||year!=null&&year>=+f.lo)&&(!f.hi||year!=null&&year<=+f.hi);
      const typeTest=!f.type||n.type===f.type;
      const albumTest=!f.album||f.album===album;
      const cityTest=!f.city||f.city===city;
      const genreTest=!f.genre||styles.includes(f.genre);
      if(!playerTest||!excludeTest)continue;
      // A replacement in a single-choice field ignores only that field.
      // All other tests, including the free-text query, must still pass.
      const common=includeTest&&personTest;
      if(common&&qTest&&datesOK&&cityTest&&genreTest&&albumTest)available.type.add(n.type);
      if(!subject||!typeTest)continue;
      if(qTest&&datesOK&&albumTest&&cityTest&&genreTest&&qualified&&hasCredits){
        // An OR alternative must be possible on its own. An AND addition
        // must coexist with every current selection on this same track.
        if(any||includeTest){
          for(const [p,i] of roster){
            if(i&&(!f.artist||(!any&&f.include.length&&personTest)||people.get(p)===f.artist))
              available.include.add(i);
          }
        }
      }
      if(!includeTest)continue;
      if(qTest&&datesOK&&albumTest&&cityTest&&genreTest)
        for(const p of artists)if(applies(p))available.artist.add(p);
      if(!personTest)continue;
      if(qTest&&datesOK&&cityTest&&genreTest&&album&&(n===t||f.type==='work'))available.album.add(album);
      if(qTest&&datesOK&&albumTest&&genreTest&&city)available.city.add(city);
      if(qTest&&datesOK&&albumTest&&cityTest)for(const g of styles)available.genre.add(g);
      if(!cityTest||!genreTest||!albumTest)continue;
      if(qTest&&year!=null){
        if(!f.hi||year<=+f.hi)available.lo.add(year);
        if(!f.lo||year>=+f.lo)available.hi.add(year);
      }
      if(!datesOK)continue;
      if(!qTest)continue;
      for(const name of [n.name,...n.aliases])available.q.add(name);
      // Do not single out an interpretation on an unconstrained work listing.
      if(!matched.has(n.id)||t&&(f.include.length||f.players.length||f.exclude.length||f.genre||f.artist||f.city||f.album||f.lo||f.hi))
        matched.set(n.id,t);
      if(hasCredits){
        for(const p of players)available.players.add(p);
        canExclude++;
        for(const i of roles)excluded.set(i,(excluded.get(i)||0)+1);
      }
    }
    for(const [i,count] of excluded)if(count<canExclude&&!f.include.includes(i))available.exclude.add(i);
    for(const k of singles)menus[k](available[k]);
    for(const k of multi)for(const box of boxes[k]){
      box.closest('label').hidden=!box.checked&&!available[k].has(box.value);
    }
    for(const [k,id] of [['players','noPlayers'],['include','noInstruments'],['exclude','noExclusions']])
      el(id).hidden=available[k].size>0||f[k].length>0;
    for(const k of ['lo','hi'])dateOptions(k,available[k]);
    const visible=suggestions.filter(o=>available.q.has(o.value));
    const list=el('suggest');
    if(list.options.length!==visible.length||visible.some((o,i)=>list.options[i]!==o))list.replaceChildren(...visible);
    return matched;
  }
  form.hidden=false;
  // Retain existing links using inst=alto-saxophone or inst=credit-double+bass.
  function restore(){
    const state=history.state?.filters;
    const saved=k=>state?state[k]:param.get(k);
    const old=state?[state.inst].filter(Boolean):param.getAll('inst');
    const legacy=old.map(id=>(get(id)?.name||id.replace(/^credit-/,'')).toLowerCase());
    for(const key of multi){
      const values=state?state[key]||[]:param.getAll(key);
      for(const box of boxes[key])box.checked=values.includes(box.value)||(key==='include'&&legacy.includes(box.value));
    }
    for(const k of [...singles,'lo','hi','q','logic']){
      const field=el(k);
      field.value=saved(k)||'';
      if(field.tagName==='SELECT'&&field.selectedIndex<0)field.selectedIndex=0;
    }
    update();
  }
  function update(){
    const data=new FormData(form);
    const f=Object.fromEntries(data);
    for(const key of multi)f[key]=data.getAll(key);
    const selected=f.include.length+f.exclude.length;
    const caption=values=>values.length>3?values.slice(0,3).join(', ')+' +'+(values.length-3):values.join(', ');
    el('instrumentCount').textContent=(f.include.length?' · '+caption(f.include):'')+
      (f.exclude.length?' · excluding '+caption(f.exclude):'');
    el('chosen').textContent=f.players.length?' · '+caption(f.players):'';
    const refined=['album','city','artist','lo','hi'].filter(k=>f[k]).length;
    el('refined').textContent=refined?' · '+refined+' active':'';
    if(f.players.length&&!el('ensemble').dataset.ready)el('ensemble').open=true;
    if(selected&&!el('inst').dataset.ready)el('inst').open=true;
    if(f.exclude.length&&!el('omit').dataset.ready)el('omit').open=true;
    if(refined&&!el('refine').dataset.ready)el('refine').open=true;
    for(const k of ['ensemble','inst','omit','refine'])el(k).dataset.ready='1';
    try{history.replaceState({filters:f},'')}catch{}
    const reversed=f.lo&&f.hi&&+f.lo>+f.hi;
    const matched=apply(f);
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
      const id=row.dataset.id;
      row.hidden=reversed||!matched.has(id);
      if(get(id).type==='work'){
        const presentation=matched.get(id);
        const hint=row.querySelector('.performance');
        if(presentation){
          const link=hint||document.createElement('a');
          link.className='performance';
          link.href=presentation.id+'.html';
          link.textContent='Matching recording · '+presentation.name+(presentation.start?' ('+presentation.start+')':'')+' →';
          if(!hint)row.append(link);
        }else hint?.remove();
      }
      if(!row.hidden)count++;
    }
    const eventLink=el('eventSearch')
    if(eventLink){
      eventLink.hidden=!el('q').value.trim()
      eventLink.href='nearby.html?q='+encodeURIComponent(el('q').value.trim())
    }
    el('jumpResults').textContent=reversed?'Check dates ↓':count+' '+(count===1?'match':'matches')+' ↓';
    el('count').textContent=reversed?'Check dates':count+(count===1?' match':' matches');
    el('total').textContent=reversed?'Start the range with the earlier year.':count?count+' matching '+(count===1?'record':'records'):'No matches in this selection. Try fewer filters.';
  }
  el('jumpResults').onclick=e=>{
    e.preventDefault();
    el('total').focus({preventScroll:true});
    el('total').scrollIntoView();
  };
  window.addEventListener('hashchange',()=>{if(!history.state?.filters)update()});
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
    const compareMenus=['first','second','role'].map(k=>choices(el(k)));
    const combinations=[];
    for(const n of sessions){
      const members=roster(n.id);
      for(const a of members)for(const b of members)for(const c of members){
        if(new Set([a.from,b.from,c.from]).size<3)continue;
        combinations.push([a.from,b.from,'']);
        for(const instrument of nodes.filter(x=>x.type==='instrument')){
          if(c.relation==='played '+instrument.name.toLowerCase()+' at')
            combinations.push([a.from,b.from,instrument.id]);
        }
      }
    }
    function compare(){
      const first=el('first').value,second=el('second').value,inst=el('role').value,d=el('matches');
      const current=[first,second,inst];
      compareMenus.forEach((refresh,i)=>refresh(new Set(combinations
        .filter(row=>current.every((v,j)=>i===j||!v||row[j]===v))
        .map(row=>row[i]))));
      d.replaceChildren();
      if(!first||!second||first===second){d.textContent='Choose two different musicians.';return}
      for(const k of [first,second]){
        const p=document.createElement('p');p.append(anchor(k),' · ',get(k).bio);d.append(p);
      }
      const list=document.createElement('ul');
      for(const n of sessions){
        const people=roster(n.id);
        if(![first,second].every(k=>people.some(e=>e.from===k)))continue;
        const others=people.filter(e=>![first,second].includes(e.from)&&(!inst||e.relation==='played '+get(inst).name.toLowerCase()+' at'));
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
  const discOptions=choices(artist);
  function filterDiscs(){
    const possible=new Set();
    let count=0
    for(const group of sections){
      const name=group.dataset.artist
      let hits=0
      for(const li of group.querySelectorAll('li')){
        const matched=norm(name+' '+li.querySelector('strong').textContent).includes(norm(term.value))
        if(matched)possible.add(name)
        li.hidden=Boolean((artist.value&&artist.value!==name)||!matched)
        if(!li.hidden)hits++
      }
      group.hidden=!hits
      count+=hits
    }
    discOptions(possible)
    el('discCount').textContent=count+' matching artist and title '+(count===1?'entry':'entries')
  }
  artist.onchange=term.oninput=filterDiscs
  el('discClear').onclick=()=>{artist.value=term.value='';filterDiscs()}
  filterDiscs()
}
