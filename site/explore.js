'use strict';
// Leave YouTube to native HTTPS app links. Android browsers such as Brave
// can match Chrome's user agent without supporting the same intent behavior.
function spotifyIntent(url) {
  if(url.origin!=='https://open.spotify.com' || url.username || url.password) return null;
  return 'intent://'+url.host+url.pathname+url.search+
    '#Intent;scheme=https;package=com.spotify.music;S.browser_fallback_url='+encodeURIComponent(url.href)+';end';
}
if(/Android/.test(navigator.userAgent) && /Chrome\/\d+.*Safari\/[^ ]+$/.test(navigator.userAgent)
   && !/; wv|SamsungBrowser|OPR\/|EdgA|Firefox/.test(navigator.userAgent)){
  document.addEventListener('click',event=>{
    if(event.defaultPrevented || event.button!==0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    const link=event.target.closest('a[href^="https://open.spotify.com/"]');
    if(!link || link.hasAttribute('download')) return;
    const intent=spotifyIntent(new URL(link.href,document.baseURI));
    if(intent){event.preventDefault();location.assign(intent)}
  });
}
const clocks=[...document.querySelectorAll('.streams [data-zone]')].map(node=>[
  node,new Intl.DateTimeFormat('en-US',{timeZone:node.dataset.zone,weekday:'short',hour:'numeric',minute:'2-digit'})
]);
function showVenueTimes(){
  for(const [node,clock] of clocks) node.textContent=' · '+clock.format(new Date())+' local time';
}
if(clocks.length){showVenueTimes();setInterval(showVenueTimes,15000)}
const el=id=>document.getElementById(id);
const menu=el('menu');
menu.hidden=false;
document.documentElement.classList.add('js');
function toggle(open){
  menu.setAttribute('aria-expanded',String(open));
  el('nav').classList.toggle('open',open);
}
const moreNav=el('moreNav');
document.addEventListener('click',e=>{
  if(!moreNav.contains(e.target))moreNav.open=false;
});
moreNav.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.stopPropagation();moreNav.open=false;moreNav.querySelector('summary').focus()}
});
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
  const metadata=['type','genre','album','city','artist','lead','year','service'];
  const multi=['players','include','exclude',...metadata];
  const boxes={}, widgets={};
  const lookup=k=>new Map([...el(k).options].slice(1).map(o=>[o.textContent,o.value]));
  const people=lookup('artist'),cities=lookup('city');
  function makeDropdown(key){
    const original=el(key),label=original.closest('label'),title=label.firstChild.textContent;
    const wrap=document.createElement('div');
    wrap.className='facet';
    wrap.innerHTML='<span></span><details><summary></summary><div class="picker"><input type="search" autocomplete="off" placeholder="Find an option"><div class="checklist"></div><p hidden>No matching options</p><div class="pickerActions"><button type="button">Clear</button><button type="button">Done</button></div></div></details>';
    const find=q=>wrap.querySelector(q);
    const details=find('details'),summary=find('summary'),list=find('.checklist'),query=find('input');
    summary.id=key;
    find('span').textContent=title;
    query.setAttribute('aria-label','Find in '+title);
    const labels=new Map();
    boxes[key]=[...original.options].slice(1).map(option=>{
      const row=document.createElement('label'), box=document.createElement('input');
      box.type='checkbox';box.name=key;box.value=option.value;
      labels.set(box.value,option.textContent);
      row.append(box,document.createTextNode(option.textContent));
      list.append(row);
      return box;
    });
    let options=new Set();
    function draw(){
      const selected=[],term=clean(query.value);
      let shown=0;
      for(const box of boxes[key]){
        const text=labels.get(box.value);
        if(box.checked)selected.push(text);
        box.parentNode.hidden=(!box.checked&&!options.has(box.value))||!clean(text).includes(term);
        if(!box.parentNode.hidden)shown++;
      }
      find('p').hidden=shown>0;
      summary.textContent=selected.length>1?selected.length+' selected':selected[0]||(key==='exclude'?'None':'Any');
      summary.setAttribute('aria-label',title+', '+(selected.join(', ')||summary.textContent));
      summary.title=selected.join(', ');
      wrap.classList.toggle('picked',selected.length>0);
    }
    query.oninput=e=>{e.stopPropagation();draw()};
    query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('label:not([hidden]) input')?.focus()}};
    details.ontoggle=()=>{
      if(details.open){
        list.scrollTop=0;
        for(const sibling of form.querySelectorAll('.facet details[open]'))if(sibling!==details)sibling.open=false;
        query.focus({preventScroll:true});
      }else{query.value='';draw()}
    };
    details.onkeydown=e=>{
      if(e.key==='Escape'){e.preventDefault();details.open=false;summary.focus()}
    };
    details.onfocusout=e=>{if(e.relatedTarget&&!details.contains(e.relatedTarget))details.open=false};
    find('button').onclick=()=>{for(const b of boxes[key])b.checked=false;query.value='';el('results').scrollTop=0;update();query.focus()};
    find('button:last-child').onclick=()=>{details.open=false;summary.focus()};
    label.replaceWith(wrap);
    widgets[key]=values=>{options=values;draw()};
  }
  multi.forEach(makeDropdown);
  document.addEventListener('click',e=>{
    for(const item of form.querySelectorAll('.facet details[open]'))if(!item.contains(e.target))item.open=false;
  });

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
    const available=Object.fromEntries([...multi,'lo','hi','q'].map(k=>[k,new Set()]));
    const words=clean(f.q).split(' ');
    const matched=new Map(),excluded=new Map();
    const any=f.logic==='any';
    let canExclude=0;
    for(const x of facts){
      const {n,t,roster,roles,artists,players,year,city,styles}=x;
      const album=t?.releaseKey;
      const hasCredits=Boolean(roster?.length);
      const workAllowed=!t||n===t||f.type.includes('work')||
        (!f.album.length&&(f.include.length||f.exclude.length));
      if(!f.players.every(p=>players?.has(p)))continue;
      if(f.exclude.length&&(!hasCredits||f.exclude.some(i=>roles.has(i))))continue;
      const includeOK=!f.include.length||(hasCredits&&(any?
        f.include.some(i=>roles.has(i)):f.include.every(i=>roles.has(i))));
      const qualified=p=>!f.include.length||roster?.some(([name,i])=>people.get(name)===p&&f.include.includes(i));
      const creditPeople=[...artists].filter(qualified);
      const values={
        type:n.isEnsemble?[n.type,'ensemble']:[n.type],genre:styles,album:album?[album]:[],city:city?[city]:[],
        artist:creditPeople,lead:t?.leads||[],year:year==null?[]:[String(year)],
        service:album && releases[album].service ? [releases[album].service] : []
      };
      const failed=metadata.filter(k=>f[k].length&&!values[k].some(v=>f[k].includes(v)));
      const qOK=words.every(w=>x.words.includes(w));
      const lower=!f.lo||year!=null&&year>=+f.lo;
      const upper=!f.hi||year!=null&&year<=+f.hi;
      if(qOK&&lower&&upper){
        if(includeOK&&failed.length<2){
          for(const k of failed.length?failed:metadata){
            if(!workAllowed&&k!=='type')continue;
            if(k==='album'&&n!==t&&!f.type.includes('work'))continue;
            for(const v of values[k])available[k].add(v);
          }
        }
        if(hasCredits&&workAllowed&&!failed.some(k=>k!=='artist')&&(any||includeOK)){
          for(const [p,i] of roster)
            if(i&&(!f.artist.length||f.artist.includes(people.get(p))||(!any&&f.include.length&&!failed.length)))
              available.include.add(i);
        }
      }
      if(!workAllowed||failed.length||!includeOK||!qOK)continue;
      if(year!=null){
        if(upper)available.lo.add(year);
        if(lower)available.hi.add(year);
      }
      if(!lower||!upper)continue;
      for(const name of [n.name,...n.aliases])available.q.add(name);
      if(!matched.has(n.id)||t&&(multi.some(k=>k!=='type'&&f[k].length)||f.lo||f.hi))
        matched.set(n.id,t);
      if(hasCredits){
        for(const p of players)available.players.add(p);
        canExclude++;
        for(const i of roles)excluded.set(i,(excluded.get(i)||0)+1);
      }
    }
    for(const [i,count] of excluded)if(count<canExclude&&(any||!f.include.includes(i)))available.exclude.add(i);
    for(const k of multi)widgets[k](available[k]);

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
      const values=state?[state[key]||[]].flat():param.getAll(key);
      for(const box of boxes[key])box.checked=values.includes(box.value)||(key==='include'&&legacy.includes(box.value));
    }
    for(const k of ['lo','hi','q','logic']){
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
    if(f.lo||f.hi)form.querySelector('.range').open=true;
    try{history.replaceState({filters:f},'')}catch{}
    const reversed=f.lo&&f.hi&&+f.lo>+f.hi;
    const matched=apply(f);
    const picks=el('picks');
    picks.replaceChildren();
    for(const key of multi){
      for(const box of boxes[key]){
        if(!box.checked)continue;
        const remove=document.createElement('button');
        remove.type='button';
        const title=el(key).closest('.facet').querySelector('span').textContent;
        const text=box.parentNode.textContent;
        remove.textContent=(key==='exclude'?'Without ':'')+text+' ×';
        remove.setAttribute('aria-label','Remove '+text+' from '+title);
        remove.onclick=()=>{
          box.checked=false;
          el('results').scrollTop=0;
          update();
          el(key).focus();
        };
        picks.append(remove);
      }
    }
    picks.hidden=!picks.childElementCount;
    const view=el('albumView')
    const edition=f.album.length===1?f.album[0]:'';
    // Surface the exact profile without changing the album order or narrowing the results.
    const query=clean(f.q);
    const exact=query&&!f.album.length ? nodes.filter(n=>(n.type==='person'||n.type==='ensemble'||n.isEnsemble) &&
      [n.name,...n.aliases].some(name=>clean(name)===query)) : [];
    const first=exact.length===1 && matched.has(exact[0].id) ? exact[0].id : '';
    if(view.dataset.key!==edition || view.dataset.first!==first){
      view.dataset.first=first;
      view.dataset.key=edition
      const release=releases[edition]
      view.hidden=!release
      view.replaceChildren()
      if(release){
        const title=document.createElement('h2'),by=document.createElement('p'),play=document.createElement('a'),clear=document.createElement('button')
        title.textContent=release.title
        by.textContent=release.artist+' · Track titles may vary by edition or service.'
        play.className='fullAlbum'
        play.href=release.url
        play.textContent=release.service ? 'Full album on '+release.service+' ↗' : 'CD details on MusicBrainz ↗'
        clear.type='button'
        clear.textContent='All albums'
        clear.onclick=()=>{boxes.album.forEach(b=>b.checked=false);update();el('total').focus()}
        view.append(title,by,play,clear)
      }
      const list=el('results').querySelector('ul')
      const ordered=release?[...rows].sort((a,b)=>(get(a.dataset.id).position??Infinity)-(get(b.dataset.id).position??Infinity)):
        first?[...rows].sort((a,b)=>(b.dataset.id===first)-(a.dataset.id===first)):rows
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
  form.oninput=()=>{el('results').scrollTop=0;update()};
  form.onsubmit=e=>{
    e.preventDefault();
    update();
    el('jumpResults').click();
  };
  form.onreset=()=>setTimeout(()=>{el('results').scrollTop=0;update()},0);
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
