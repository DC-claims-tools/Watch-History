// The title dialog has a fixed frame. Only its selected page scrolls.
// Each open title owns its requests, page positions and unsaved personal fields.
const titlePanel=(()=>{
 let state=null;
 const paths={
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',close:'M6 6l12 12M6 18L18 6',
  pin:'M6 3h12l-2 2v5l3 4v1H5v-1l3-4V5L6 3M12 15v7',
  list:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7h.01',
  cast:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2m11-14a4 4 0 1 1-8 0 4 4 0 1 1 8 0m4-3a4 4 0 0 1 0 7m1 4a5 5 0 0 1 4 5v1',
  play:'M5 3l15 9-15 9Z',notes:'M14 3H4v18h16V9zM14 3v6h6M8 13h8M8 17h5',
  calendar:'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M8 14h2M14 14h2M8 17h2',
  check:'M4 12l5 5L20 6',arrow:'M5 12h14m-6-6 6 6-6 6',
  more:'M4 12h.1M12 12h.1M20 12h.1',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',
  link:'M6 18L19 5M8 5h11v11',star:'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z'
 };
 const icon=(name,size=17)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='more'?4:1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
 const btn=(what,text,opts='')=>`<button type="button" data-do="${what}" ${opts}>${text}</button>`;
 const round=(action,label,symbol,extra='')=>btn(action,icon(symbol),`aria-label="${esc(label)}" title="${esc(label)}" class="tp-icon" ${extra}`);
 const image=(url,cls,loading='lazy')=>safeUrl(url)?`<img src="${esc(safeUrl(url))}" alt="" class="${cls}" loading="${loading}" referrerpolicy="no-referrer" onerror="this.remove()">`:'';
 const portrait=(url,name,cls='')=>`<span class="tp-photo ${cls}"><span>${esc(String(name||'').split(' ').slice(0,2).map(x=>x[0]).join(''))}</span>${image(url,'')}</span>`;
 const link=(url,label)=>safeUrl(url)?`<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('link',14)}</a>`:'';
 const date=v=>!v?'':/^\d{4}-\d{2}-\d{2}$/.test(v)?displayAirdate(v):String(v);
 const join=bits=>bits.filter(Boolean).map(esc).join(' <span class="tp-dot">·</span> ');
 const facts=rows=>'<dl class="tp-facts">'+rows.filter(x=>x[1]).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>';
 const pad=n=>String(n).padStart(2,'0');
 const code=e=>'S'+pad(e.season)+' E'+pad(e.number);
 const tmImage=(path,size='w185')=>path?'https://image.tmdb.org/t/p/'+size+path:'';
 const current=()=>state.saved?db.items[state.id]:state.original;
 const live=s=>state===s&&!s.controller.signal.aborted&&!endingDeviceSession;
 const tabs=()=>[['overview','Overview','info'],...(current().type==='tv'?[['episodes','Episodes','list']]:[]),['cast','Cast','cast'],['watch','Watch','play'],...(state.saved?[['personal','My list','notes']]:[])];
 const scroller=()=>$('tpScroll');
 const seasonList=()=>{
  const t=current();
  if(state.saved||!state.seasons.length)return Object.values(t.seasons||{}).sort((a,b)=>a.number-b.number);
  return state.seasons;
 };
 function push(){
  try{history.pushState({whDetails:state.marker},'',location.href)}catch{}
 }
 function dispose(pop=false){
  if(!state)return;
  const s=state;state=null;
  clearTimeout(s.noticeTimer);s.noticeObserver?.disconnect();
  s.controller.abort();
  const dialog=$('modal');
  dialog.classList.remove('tp-sheet');
  dialog.removeAttribute('aria-labelledby');
  if(!pop&&history.state?.whDetails===s.marker)history.back();
 }
 function close(pop=false){
  dispose(pop);closeModal();
 }
 function back(pop=false){
  const s=state;
  if(!s)return;
  if(s.sub){s.sub=null;paint(false);($(s.focus)||$('tpTab-'+s.tab))?.focus({preventScroll:true})}
  else if(s.trail.length)change(s.trail.pop(),false);
  else return close(pop);
  if(pop)push();
 }
 window.addEventListener('popstate',()=>{
  if(!state||history.state?.whDetails===state.marker)return;
  back(true);
 });
 function remember(){
  if(!state||!scroller())return;
  if(!state.sub)state.positions[positionKey()]=scroller().scrollTop;
 }
 function positionKey(){return state.tab==='episodes'?'episodes-'+state.season:state.tab}
 function change(tab,record=true){
  remember();
  if(record&&state.tab!==tab){
   const visited=state.trail.lastIndexOf(tab);
   if(visited>=0)state.trail.length=visited;
   else state.trail.push(state.tab);
  }
  state.sub=null;state.tab=tab;
  paint(false);
 }
 function enter(sub,focus){
  remember();state.focus=focus;state.sub=sub;paint(false);
  $('tpBack')?.focus({preventScroll:true});
 }
 function show(t,saved,initial){
  if(!t||endingDeviceSession)return;
  const dialog=$('modal');
  const replacing=!!state;
  if(state)dispose(true);
  const i=info(t),season=i.next?.season??i.nextEpisode?.season??Object.values(t.seasons||{})[0]?.number??1;
  const s=state={id:t.id,saved,original:t,tab:initial||'overview',season,positions:{},trail:[],controller:new AbortController(),
   marker:uid(),sub:null,search:'',unwatched:false,expanded:null,episodes:new Map(),actors:new Map(),seasons:[],cast:[],crew:[],d:{},videos:[],providers:null,loading:true,draft:null};
  activeId=saved?t.id:null;
  modal(t.title,'<div id="tpHeader"></div><div id="tpTabs"></div><div id="tpTools"></div><div id="tpScroll" tabindex="0" role="region"></div>');
  const notice=$('modalNotice');
  s.noticeObserver=new MutationObserver(()=>{
   clearTimeout(s.noticeTimer);
   if(notice.textContent)s.noticeTimer=setTimeout(()=>notice.classList.add('hidden'),3600);
  });
  s.noticeObserver.observe(notice,{childList:true});
  dialog.classList.add('tp-sheet');dialog.setAttribute('aria-labelledby','tpName');
  dialog.scrollTop=0;$('modalBody').scrollTop=0;
  $('modalBody').addEventListener('click',click,{signal:s.controller.signal});
  $('modalBody').addEventListener('change',onChange,{signal:s.controller.signal});
  $('modalBody').addEventListener('input',onInput,{signal:s.controller.signal});
  $('modalBody').addEventListener('submit',onSubmit,{signal:s.controller.signal});
  dialog.addEventListener('cancel',ev=>{ev.preventDefault();back()},{signal:s.controller.signal});
  dialog.addEventListener('close',()=>{if(!dialog.open&&live(s))dispose()},{signal:s.controller.signal});
  if(replacing&&history.state?.whDetails)history.replaceState({whDetails:s.marker},'',location.href);else push();
  paint(false);
  $('tpClose').focus({preventScroll:true});
  load(s);
 }
 function update(id){
  if(!state||state.id!==id||!state.saved)return false;
  if(!db.items[id]||db.items[id].trashedAt){close();return true}
  if(state.sub?.type==='tools')back();else if(!state.sub)paint();else header();
  return true;
 }
 function header(){
  const t=current(),s=state,d=s.d,i=info(t),tv=t.type==='tv';
  const year=t.year||String(d.premiered||d.first_air_date||d.release_date||'').slice(0,4);
  const network=d.network?.name||d.webChannel?.name||d.networks?.[0]?.name;
  const status=d.status||t.catalogStatus, posterUrl=t.poster||d.image?.medium||tmImage(d.poster_path,'w342');
  const pct=i.total?Math.round(i.watched/i.total*100):0;
  const progress=s.saved&&tv&&i.total?`<div class="tp-progress"><span><i style="width:${pct}%"></i></span><b>${i.watched} / ${i.total} watched</b></div>`:'';
  $('tpHeader').innerHTML=`${image(s.backdrop||posterUrl,'tp-art'+(s.backdrop?'':' tp-blur'),'eager')}
   <div class="tp-poster">${icon('play',24)}${image(posterUrl,'','eager')}</div>
   <div class="tp-identity">
    <div class="tp-kicker">${join([tv?'Series':'Movie',year,s.saved?i.status:'Preview'])}</div>
    <h2 id="tpName" title="${esc(t.title)}">${esc(t.title)}</h2>
    <div class="tp-byline">${join([network,tv&&i.seasons?i.seasons+(i.seasons===1?' season':' seasons'):null,status,d.averageRuntime||d.runtime||t.runtime?(d.averageRuntime||d.runtime||t.runtime)+' min':''])}</div>
    ${progress}
   </div>
   <div class="tp-actions">${s.saved?round('pin',t.pinned?'Unpin title':'Pin title','pin',`aria-pressed="${!!t.pinned}"`):''}${round('close','Close details','close','id="tpClose"')}</div>`;
 }
 function paint(keep=true){
  const s=state;if(!s||!current())return;
  if(keep)remember();
  const focus=document.activeElement?.id;
  header();
  const sections=tabs();
  $('tpTabs').innerHTML=sections.map(([key,label,sym])=>btn('tab',icon(sym)+label,`id="tpTab-${key}" data-tab="${key}" aria-pressed="${s.tab===key}" aria-controls="tpScroll"`)).join('');
  const target=s.sub?.from||sections.find(t=>t[0]===s.trail.at(-1))?.[1];
  $('tpTools').innerHTML=s.sub?`<div class="tp-backrow">${btn('back',icon('left')+' Back to '+esc(target),'id="tpBack"')}<strong>${esc(s.sub.label)}</strong></div>`:s.tab==='episodes'?seasonTools():s.tab==='cast'?castTools():'';
  const root=scroller();
  root.setAttribute('aria-label',s.sub?.label||sections.find(t=>t[0]===s.tab)?.[1]||'Details');
  root.innerHTML=s.sub?subPage():({overview,episodes:episodeList,cast:castGrid,watch,personal})[s.tab]();
  root.scrollTop=s.sub?0:(s.positions[positionKey()]||0);
  if(keep&&focus)$(focus)?.focus({preventScroll:true});
 }
 function catalogUpdate(s){
  if(!live(s))return;
  if(s.sub||s.tab==='personal'||s.tab==='episodes'&&s.saved){header();return}
  const f=$('tpSearch'),focused=f&&document.activeElement===f;
  const a=f?.selectionStart,b=f?.selectionEnd;
  paint();
  if(focused)$('tpSearch')?.setSelectionRange(a,b);
 }
 function pending(text){return state.loading?'<p class="tp-muted" role="status">Loading…</p>':`<p class="tp-muted">${esc(text)}</p>`}
 function overview(){
  const t=current(),s=state,d=s.d,i=info(t),tv=t.type==='tv';
  const first=d.premiered||d.first_air_date||d.release_date||t.releaseDate||t.seasonPremieres?.[1]||episodes(t).find(e=>e.season===1&&e.number===1)?.airdate;
  const ended=/^(ended|cancelled|canceled)$/i.test(d.status||t.catalogStatus||'');
  const rating=d.rating?.average??(d.vote_count?d.vote_average:null);
  const genres=(d.genres?.length?d.genres:t.genres||[]).map(x=>x.name||x).filter(x=>typeof x==='string');
  const minutes=d.averageRuntime||d.runtime||d.episode_run_time?.[0]||t.runtime;
  const names=(d.created_by||[]).map(c=>c.name);
  const credits=role=>[...new Set(s.crew.filter(p=>p.role===role).map(p=>p.name))].slice(0,4).join(', ');
  const summary=previewPlainText(d.summary||d.overview||t.overview);
  const next=i.next, release=i.nextEpisode;
  const network=d.webChannel?.name||d.network?.name||d.networks?.map(n=>n.name).join(', ');
  const dates=[[tv?'Premiere':'Released',date(first||t.year)], [ended?'Finale':'Last aired',date(d.ended||d.last_air_date)]];
  const factsList=[
   [tv?'Episode length':'Runtime',minutes?minutes+' min':''],[d.webChannel?'Platform':'Network',network],
   [t.source==='maze'?'TVmaze rating':'TMDB rating',rating?Number(rating).toFixed(1)+' / 10':''],
   ['Language',d.language||d.spoken_languages?.map(n=>n.english_name).join(', ')||d.original_language?.toUpperCase()],
   ['Country',d.network?.country?.name||d.webChannel?.country?.name||d.production_countries?.map(c=>c.name).join(', ')],
   ['Created by',names.join(', ')||credits('Creator')],['Developed by',credits('Developer')],['Directed by',credits('Director')],
   ['Schedule',!ended&&d.schedule?.days?.length?[d.schedule.days.join(', '),d.schedule.time].filter(Boolean).join(' '):''],
   ['Last watched',s.saved&&i.last?dateText(i.last):''],['My rating',s.saved&&t.rating!==''&&t.rating!=null?t.rating+' / 10':'']
  ];
  let action='';
  if(s.saved&&tv){
   const heading=next?(i.started?'Up next':'Start watching'):release?'Upcoming':i.done?'Completed':'Episodes';
   const line=next||release;
   action=`<div class="tp-next"><div><strong>${esc(heading)}</strong><span>${line?join([code(line),line.title]):join([i.complete+' of '+i.seasons+' seasons complete',i.watched+' watched'])}</span></div>
    ${btn('jump',i.started&&next?'Continue':'Episodes'+icon('arrow',15),'class="primary"')}</div>`;
  }else if(s.saved)action=`<div class="tp-inline">${btn('movie',t.movieWatched?'Mark unwatched':'Mark watched','class="primary"')}${btn('movie-date',icon('calendar')+(t.movieWatched?'Edit date':'Log past viewing'))}</div>`;
  const sources=link(t.sourceUrl||d.url||d.homepage,'Catalogue source');
  return `<div class="tp-pad">
   ${action}
   <div class="tp-overview"><div>
    ${genres.length?'<div class="tp-genres">'+genres.map(g=>'<span>'+esc(g)+'</span>').join('')+'</div>':''}
    <div class="tp-phone-dates">${facts(dates)}</div>
    <h3>Synopsis</h3>${summary?'<p class="tp-summary">'+esc(summary)+'</p>':pending('No synopsis available.')}
    ${tv&&s.saved?releaseHTML(i):''}
    ${s.cast.length?`<div class="tp-line"><h3>Top cast</h3>${btn('all-cast','View all '+icon('right',14),'class="tp-link"')}</div>
     <div class="tp-tops">${s.cast.slice(0,4).map((p,k)=>personButton(p,k,true)).join('')}</div>`:''}
   </div><aside><h3>Details</h3><div class="tp-wide-dates">${facts(dates)}</div>${facts(factsList)}${sources}</aside></div>
   ${s.failed?'<div class="tp-inline tp-muted">Some catalogue details are unavailable.'+btn('retry','Retry')+'</div>':''}
  </div>`;
 }

 function selectedSeason(){
  const a=seasonList();
  const season=a.find(x=>x.number===state.season)||a[0];
  if(season)state.season=season.number;
  return season;
 }
 function seasonTools(){
  const t=current(),s=state,a=seasonList(),season=selectedSeason(),index=a.indexOf(season);
  if(!season)return s.saved?`<div class="tp-line">${btn(t.source==='maze'?'refresh':'add-season',t.source==='maze'?'Refresh episodes':'Add season')}</div>`:'';
  const list=season.episodes||[],w=list.filter(e=>e.watched).length;
  const options=a.map(v=>{
   const when=t.seasonPremieres?.[v.number]||v.premiereDate||v.episodes?.[0]?.airdate;
   return `<option value="${Number(v.number)}" ${v===season?'selected':''}>Season ${Number(v.number)}${when?' · '+esc(when.slice(0,4)):''}</option>`;
  }).join('');
  return `<div class="tp-season">
   <div class="tp-switch">${round('prev','Previous season','left',index===0?'disabled':'')}
   <select id="tpSeason" aria-label="Select season">${options}</select>
   ${round('next','Next season','right',index===a.length-1?'disabled':'')}</div>
   <span class="tp-count">${s.saved?w+' / '+list.length+' watched':(season.episodeOrder||list.length||'')+' episodes'}</span>
   ${s.saved?`<div class="tp-inline">${btn('filter','Unwatched',`aria-pressed="${s.unwatched}" id="tpFilter"`)}
   ${round('tools','Season and show actions','more','id="tpMore"')}</div>`:''}
  </div>`;
 }
 function episodeList(){
  const s=state,season=selectedSeason();
  if(!season)return s.saved?'<p class="tp-pad tp-muted">No episodes saved for this series yet.</p>':pending('Season information is unavailable.');
  const list=(season.episodes||[]).slice().sort((a,b)=>a.number-b.number);
  if(!list.length)return `<div class="tp-pad"><h3>Season ${Number(season.number)}</h3><p>${join([date(season.premiereDate),season.episodeOrder?season.episodeOrder+' episodes':''])}</p>${esc(previewPlainText(season.summary))}</div>`;
  const entries=list.filter(e=>!s.unwatched||!e.watched);
  if(!entries.length)return '<div class="tp-pad"><h3>Season complete</h3>'+btn('filter','Show all episodes')+'</div>';
  return '<div class="tp-episodes">'+entries.map(e=>{
   const open=s.expanded===e.id,w=e.watched,ok=available(e),eid=esc(e.id),detail=s.episodes.get(e.id)||e;
   const meta=join([!ok?'Upcoming':'',date(e.airdate)||(!ok?'Date to come':''),e.runtime?e.runtime+' min':'',w?'Watched '+(w.at?date(localDT(w.at).slice(0,10)):'· date unknown'):'']);
   const text=previewPlainText(detail.summary||detail.overview);
   return `<div class="tp-episode ${open?'tp-expanded':''} ${w?'tp-seen':''}" data-ep="${eid}">
    <div class="tp-ep-row">
    ${s.saved?`<label class="tp-tick" title="${w?'Mark unwatched':ok?'Mark watched':'Not released'}"><input data-check="${eid}" id="tpCheck-${eid}" type="checkbox" aria-label="Season ${Number(e.season)} episode ${Number(e.number)} watched" ${w?'checked':''} ${ok?'':'disabled'}><span>${icon('check',14)}</span></label>`:''}
    ${btn('expand',`<span class="tp-num">E${pad(+e.number)}</span><span class="tp-ep-main"><b>${esc(e.title||e.name)}</b><small>${meta}</small></span>${icon('down',15)}`,`class="tp-ep-title" id="tpEp-${eid}" aria-expanded="${open}"`)}
    ${s.saved&&ok?round('date',w?'Edit viewing date':'Log past viewing','calendar',`id="tpDate-${eid}"`):''}
    </div>
    ${open?`<div class="tp-synopsis">${image(detail.image?.medium||tmImage(detail.still_path,'w300'),'')}<div><strong>${join([code(e),date(e.airdate),detail.rating?.average?detail.rating.average+' / 10':''])}</strong><p>${esc(text||(s.loading?'Loading…':'No episode synopsis available.'))}</p>${w?'<small>'+esc('Watched · '+dateText(w.at))+'</small>':''}</div></div>`:''}
   </div>`;
  }).join('')+'</div>';
 }
 function seasonMenu(){
  const t=current(),season=selectedSeason(),w=season.episodes.some(e=>e.watched),can=season.episodes.some(e=>!e.watched&&available(e));
  return `<div class="tp-pad tp-menu">
   <h3>Season ${Number(season.number)}</h3>
   <div class="tp-inline">${can?btn('season-on',icon('check')+' Mark season watched','class="primary"')+btn('season-date',icon('calendar')+' Log past date'):''}
   ${w?btn('season-off','Clear season','class="danger"'):''}</div>
   <h3>Entire series</h3>
   <div class="tp-inline">${canBulkWatch(t)?watchedActionHTML(t,0,true):''}
    ${t.source==='maze'?btn('refresh','Refresh episodes'):btn('add-season','Add or edit a season')}</div>
   <p class="tp-muted">Only released episodes will be marked watched. Existing viewing dates stay the same.</p>
  </div>`;
 }
 function personButton(p,k,small=false){
  return btn('actor',`${portrait(p.image,p.name)}<strong>${esc(p.name)}</strong><small>${esc(p.role||'')}</small>`,
   `data-person="${k}" id="tpActor-${k}" class="tp-person ${small?'tp-small':''}"`);
 }
 function castTools(){
  return `<div class="tp-castbar"><strong>${state.cast.length?state.cast.length+' cast members':'Cast'}</strong>
   <label>${icon('search')}<input id="tpSearch" value="${esc(state.search)}" type="search" aria-label="Search actors or characters" placeholder="Actor or character"></label></div>`;
 }
 function castGrid(){
  const s=state,q=norm(s.search);
  const people=s.cast.map((c,k)=>norm(c.name+' '+c.role).includes(q)?personButton(c,k):'').join('');
  const crew=q?'':s.crew.filter(c=>/^(creator|developer|director|writer|executive producer|showrunner|screenplay|original music composer)$/i.test(c.role));
  return `<div class="tp-pad">${people?'<div class="tp-cast">'+people+'</div>':q?'<p>No matching actors or characters.</p>':pending('No cast details available.')}
    ${crew.length?'<h3 class="tp-section">Key crew</h3>'+facts(crew.map(c=>[c.role,c.name])):''}
    ${s.failed&&!people?btn('retry','Retry'):''}</div>`;
 }
 function actorPage(){
  const s=state,c=s.cast[s.sub.key],p=s.actors.get(c.id)||{},person=p.person||c.person||{};
  const born=person.birthday||person.birthDay;
  const profile=link(person.url||(c.source==='tmdb'?'https://www.themoviedb.org/person/'+Number(c.id):''),'Full profile');
  return `<div class="tp-pad">
    <div class="tp-profile">${portrait(c.image,c.name)}<div><h2>${esc(c.name)}</h2><p class="tp-role">${esc(c.role?'Plays '+c.role:'')}</p>
     ${facts([['Born',date(born)],['From',person.place_of_birth||person.country?.name],['Died',date(person.deathday)],['Known for',person.known_for_department]])}${profile}</div>
     ${c.characterImage?'<div class="tp-character">'+portrait(c.characterImage,c.role)+'<small>'+esc(c.role)+'</small></div>':''}
    </div>
    ${person.biography?'<p class="tp-summary">'+esc(person.biography)+'</p>':''}
    <h3 class="tp-section">Other roles</h3>
    ${p.credits?.length?'<div class="tp-credits">'+p.credits.map(x=>`<div>${portrait(x.image,x.title)}<span><strong>${esc(x.title)}</strong><small>${join([x.year,x.role])}</small></span></div>`).join('')+'</div>':
      '<p class="tp-muted">'+(!p.done&&c.id?'Loading credits…':'No other roles listed.')+'</p>'}
  </div>`;
 }
 async function actorInfo(s,c){
  if(!c.id||s.actors.has(c.id))return;
  const signal=s.controller.signal,p={};s.actors.set(c.id,p);
  try{
   if(c.source==='maze'){
    const data=await getJSON('https://api.tvmaze.com/people/'+Number(c.id)+'/castcredits?embed[]=show&embed[]=character',{signal});
    p.credits=data.map(r=>{const d=r._embedded?.show;return {title:d?.name,year:d?.premiered?.slice(0,4),image:d?.image?.medium,role:r._embedded?.character?.name}});
   }else{
    const d=await tmdbRequestWithKey(movieCredential(),'/person/'+Number(c.id)+'?append_to_response=combined_credits',signal);
    p.person=d;
    p.credits=(d.combined_credits?.cast||[]).map(x=>({title:x.title||x.name,year:(x.first_air_date||x.release_date)?.slice(0,4),image:tmImage(x.poster_path),role:x.character}));
   }
   p.credits=p.credits.filter(x=>x.title&&x.title!==s.original.title).sort((a,b)=>(b.year||0)-(a.year||0)).slice(0,20);
  }catch{p.credits=[]}
  p.done=true;
  if(live(s)&&s.sub?.type==='actor'&&s.cast[s.sub.key]===c){
   const top=scroller().scrollTop;scroller().innerHTML=actorPage();scroller().scrollTop=top;
  }
 }
 function watch(){
  const s=state,t=current(),p=s.providers;
  const options=[['flatrate','Subscription'],['free','Free'],['ads','With ads'],['rent','Rent'],['buy','Buy']].filter(([k])=>p?.[k]?.length);
  return `<div class="tp-pad"><h3>Where to watch in Canada</h3>
   ${options.map(([k,title])=>`<div class="tp-provider"><b>${title}</b><div class="tp-inline">${p[k].map(x=>`<span>${image(tmImage(x.logo_path,'w92'),'')}${esc(x.provider_name)}</span>`).join('')}</div></div>`).join('')||pending('No Canadian provider listings available.')}
   ${link(p?.link,'View availability')||link(s.d.officialSite,'Official site')}
   <h3 class="tp-section">Trailers & teasers</h3>
   ${s.videos.map(v=>`<p>${link('https://www.youtube.com/watch?v='+encodeURIComponent(v.key),v.name||v.type)}</p>`).join('')||link('https://www.youtube.com/results?search_query='+encodeURIComponent(t.title+' '+(t.year||'')+' official trailer'),'Find trailers on YouTube')}
   <p class="tp-muted tp-section">Catalogue data from TVmaze and TMDB. Availability from JustWatch via TMDB.</p></div>`;
 }
 function personal(){
  const t=current(),d=state.draft||{drating:t.rating??'',dnotes:t.notes||'',dstatus:['paused','dropped'].includes(t.status)?t.status:'watchlist',dalias:(t.aliases||[]).join(', ')};
  return `<form class="tp-pad tp-edit" id="tpPersonal">
   <div class="tp-line"><h3>Personal details</h3>${btn('collections','Collections ('+collectionIds(t).length+')','id="tpCollections"')}</div>
   <div class="tp-fields"><label>My rating / 10<input type="number" id="drating" min="0" max="10" step="0.5" value="${esc(d.drating)}"></label>
   <label>Library status<select id="dstatus">${[['watchlist','Automatic'],['paused','On hold'],['dropped','Dropped']].map(([v,label])=>`<option value="${v}" ${d.dstatus===v?'selected':''}>${label}</option>`).join('')}</select></label></div>
   <label>Notes<textarea rows="4" id="dnotes" placeholder="What did you think?">${esc(d.dnotes)}</textarea></label>
   <label>Alternate titles<input id="dalias" value="${esc(d.dalias)}" placeholder="Separate with commas"></label>
   <div class="tp-line"><button class="primary">Save details</button>${btn('remove','Remove title','class="danger ghost"')}</div>
  </form>`;
 }
 function subPage(){
  const t=current(),sub=state.sub;
  if(sub.type==='actor')return actorPage();
  if(sub.type==='tools')return seasonMenu();
  if(sub.type==='collections')return `<form class="tp-pad tp-edit" id="tpGroups">
   ${collections().map(c=>`<label class="tp-group"><input type="checkbox" value="${esc(c.id)}" ${collectionIds(t).includes(c.id)?'checked':''}>${esc(c.title)}</label>`).join('')}
   <label>New collection<input id="tpNewGroup" maxlength="80" placeholder="Optional"></label><div><button class="primary">Save collections</button></div></form>`;
  if(sub.type==='season')return `<form class="tp-pad tp-edit" id="tpSeasonEdit">
    <label>Season number<input id="snum" type="number" min="1" max="999" required value="${Math.max(0,...Object.keys(t.seasons||{}).map(Number))+1}"></label>
    <label>Number of episodes<input type="number" id="scount" min="1" max="500" required></label>
    <div><button class="primary">Save season</button></div></form>`;
  const e=episodes(t).find(x=>x.id===sub.eid);
  const at=t.type==='movie'?t.movieWatched?.at:e?.watched?.at;
  return `<form class="tp-pad tp-edit" id="tpDateForm"><h3>${esc(e?code(e)+' · '+e.title:t.title)}</h3>
   ${sub.season?'<p>Apply to unwatched, released episodes in season '+Number(sub.season)+'.</p>':''}
   <label>Viewing date and time<input type="datetime-local" id="watchedDate" required value="${localDT(at||new Date())}" max="${localDT()}"></label>
   <div class="tp-inline"><button class="primary">Save date</button>${btn('unknown','Date unknown')}</div>
  </form>`;
 }

 function onInput(e){
  const el=e.target;
  if(el.id==='tpSearch'){
   state.search=el.value;scroller().innerHTML=castGrid();scroller().scrollTop=0;
  }else if(el.closest('#tpPersonal')){
   state.draft=Object.fromEntries(['drating','dstatus','dnotes','dalias'].map(k=>[k,$(k).value]));
  }
 }
 function onChange(e){
  const el=e.target;
  if(el.id==='tpSeason')switchSeason(Number(el.value));
  if(el.id==='snum')$('scount').value=current().seasons?.[el.value]?.episodes.length||'';
  if(el.dataset.check){
   const item=copyTitle(state.id),ep=episodes(item).find(x=>x.id===el.dataset.check);
   if(!ep||!available(ep)){paint();return}
   ep.watched=el.checked?{at:now()}:null;
   persist(item,'Episode progress');
  }
 }
 async function persist(t,message){
  const s=state;
  const ok=await recordUpdate(t,true);
  if(ok)render();
  if(!live(s))return;
  if(ok){
   if(message==='Details')s.draft=null;
   if(s.sub)back();else paint();
   notify(message+' saved online');
  }else{if(!s.sub)paint();notify('Could not save. Check your connection and try again.')}
 }
 function applyViewing(at){
  const sub=state.sub,t=copyTitle(state.id);
  if(sub.season){
   for(const ep of t.seasons[sub.season].episodes)if(available(ep)&&!ep.watched)ep.watched={at};
  }else if(t.type==='movie')t.movieWatched={at};
  else{
   const ep=episodes(t).find(e=>e.id===sub.eid);
   if(!ep||!available(ep))return;
   ep.watched={at};
  }
  persist(t,'Viewing date');
 }
 async function onSubmit(e){
  e.preventDefault();
  if(!state.saved)return;
  const s=state,t=copyTitle(s.id);
  switch(e.target.id){
   case 'tpPersonal':
    t.rating=$('drating').value===''?'':+$('drating').value;t.status=$('dstatus').value;
    t.notes=$('dnotes').value;t.aliases=$('dalias').value.split(',').map(x=>x.trim()).filter(Boolean);
    return persist(t,'Details');
   case 'tpSeasonEdit':{
    const n=+$('snum').value,count=+$('scount').value;
    if(t.seasons[n]?.episodes.slice(count).some(ep=>ep.watched))return notify('This would remove recorded viewing dates. Keep those episodes or clear them first.');
    makeSeason(t,n,count);s.season=n;return persist(t,'Season');
   }
   case 'tpDateForm':{
    const value=$('watchedDate').value;if(!value||new Date(value)>new Date())return notify('Choose a past date.');
    return applyViewing(new Date(value).toISOString());
   }
   case 'tpGroups':{
    const title=$('tpNewGroup').value.trim(),ids=[...e.target.querySelectorAll('input:checked')].map(x=>x.value);
    if(title){
     if(collections().some(c=>norm(c.title)===norm(title)))return notify('That collection already exists.');
     const id='collection-'+uid();
     if(!await recordUpdate({id,type:'collection',title,addedAt:now()},true)||!live(s))return;
     ids.push(id);
    }
    return persist({...current(),collectionIds:ids},'Collections');
   }
  }
 }
 function switchSeason(n){
  if(n==null)return;remember();state.season=n;state.expanded=null;paint(false);
 }
 function click(e){
  const b=e.target.closest('button[data-do]');if(!b||b.disabled||!state)return;
  const s=state,t=current(),id=s.id,ep=b.closest('[data-ep]')?.dataset.ep,action=b.dataset.do;
  const from=tabs().find(x=>x[0]===s.tab)[1];
  switch(action){
   case 'tab':return change(b.dataset.tab);
   case 'back':return back();
   case 'close':return close();
   case 'pin':return toggleTitlePin(id);
   case 'all-cast':return change('cast');
   case 'retry':s.failed=false;s.loading=true;paint();return load(s);
   case 'actor':{
    const key=Number(b.dataset.person),c=s.cast[key];
    enter({type:'actor',from,label:'Actor profile',key},b.id);actorInfo(s,c);return;
   }
   case 'jump':{
    const i=info(t),next=i.next||i.nextEpisode;
    if(next){s.season=next.season;s.unwatched=false}
    change('episodes');
    if(next)$('tpEp-'+next.id)?.scrollIntoView({block:'nearest'});
    return;
   }
   case 'prev':case 'next':{
    const list=seasonList(),idx=list.indexOf(selectedSeason());
    return switchSeason(list[idx+(action==='prev'?-1:1)]?.number);
   }
   case 'filter':s.unwatched=!s.unwatched;s.positions[positionKey()]=0;paint(false);return;
   case 'expand':
    s.expanded=s.expanded===ep?null:ep;paint();
    if(s.expanded)$('tpEp-'+ep)?.closest('.tp-episode')?.scrollIntoView({block:'nearest'});return;
   case 'tools':return enter({type:'tools',from,label:'Season '+s.season+' options'},b.id);
   case 'movie':return toggleMovie(id);
   case 'date':case 'movie-date':case 'season-date':
    return enter({type:'date',from,label:'Viewing date',eid:ep,season:action==='season-date'?s.season:null},b.id);
   case 'unknown':return applyViewing(null);
   case 'collections':return enter({type:'collections',from,label:'Collections'},b.id);
   case 'remove':return removeItem(id);
   case 'add-season':return enter({type:'season',from,label:'Edit seasons'},b.id);
   case 'season-on':case 'season-off':{
    const item=copyTitle(id),stamp=now();
    for(const x of item.seasons[s.season].episodes){
     if(action==='season-off')x.watched=null;
     else if(!x.watched&&available(x))x.watched={at:stamp};
    }
    return persist(item,'Season progress');
   }
   case 'refresh':
    b.disabled=true;b.textContent='Refreshing…';
    updateCatalogue(id,true).then(ok=>{
     if(!live(s))return;
     if(s.sub?.type==='tools')back();else paint();
     if(ok)render();
     notify(ok?'Episodes refreshed.':'Refresh unavailable. Saved episodes are unchanged.');
    });return;
  }
 }
 // Read catalogue metadata without updating any saved title or watch progress.
 async function load(s){
  const t=s.original,key=movieCredential(),ext=String(t.externalId||''),signal=s.controller.signal;
  const tv=t.type==='tv',kind=tv?'tv':'movie';
  const tm=path=>tmdbRequestWithKey(key,path,signal);
  const maze=path=>getJSON('https://api.tvmaze.com/shows/'+ext+path,{signal});
  let tmId=null;
  const value=r=>r.status==='fulfilled'?r.value:null;
  try{
   if(!/^\d+$/.test(ext))return;
   if(t.source==='maze'){
    const show=await maze('?embed%5B%5D=cast&embed%5B%5D=episodes&embed%5B%5D=crew&embed%5B%5D=images');
    if(!live(s))return;
    s.d=show;
    const {cast=[],episodes:list=[],images=[],crew=[]}=show._embedded||{};
    s.cast=cast.filter(x=>x.person?.name).map(x=>({source:'maze',person:x.person,id:x.person.id,name:x.person.name,role:x.character?.name||'',image:x.person.image?.medium,characterImage:x.character?.image?.medium}));
    const groups=new Map();
    for(const e of list){
     const id='maze-ep-'+e.id;s.episodes.set(id,e);
     if(!Number.isInteger(e.season)||!Number.isInteger(e.number))continue;
     if(!groups.has(e.season))groups.set(e.season,{number:e.season,episodes:[]});
     groups.get(e.season).episodes.push({...e,id,title:e.name,releaseUnknown:!e.airdate});
    }
    s.seasons=[...groups.values()];
    const backgrounds=images.filter(x=>x.type==='background');
    s.backdrop=(backgrounds.find(x=>x.main)||backgrounds[0])?.resolutions?.original?.url;
    s.crew=crew.map(x=>({name:x.person?.name,role:x.type}));
    if(key&&s.d.externals?.imdb){
     catalogUpdate(s);
     try{tmId=(await tm('/find/'+encodeURIComponent(s.d.externals.imdb)+'?external_source=imdb_id')).tv_results?.[0]?.id}catch{}
    }
   }else if(t.source==='tmdb'&&key){
    tmId=ext;
    const path='/'+kind+'/'+tmId;
    const [main,credits]=await Promise.allSettled([tm(path),tm(path+'/credits')]);
    if(!live(s))return;
    s.d=value(main)||{};s.failed=!value(main)||!value(credits);
    s.backdrop=tmImage(s.d.backdrop_path,'w1280');
    s.cast=(value(credits)?.cast||[]).filter(x=>x.name).map(c=>({source:'tmdb',name:c.name,role:c.character||'',id:c.id,image:tmImage(c.profile_path)}));
    s.crew=(value(credits)?.crew||[]).map(x=>({name:x.name,role:x.job}));
    s.seasons=(s.d.seasons||[]).filter(v=>v.season_number>0).map(v=>({number:v.season_number,premiereDate:v.air_date,episodeOrder:v.episode_count,summary:v.overview}));
   }
   if(tmId&&key&&live(s)){
    if(t.source==='tmdb')catalogUpdate(s);
    const path='/'+kind+'/'+encodeURIComponent(tmId);
    const [v,p,extra]=await Promise.allSettled([tm(path+'/videos'),tm(path+'/watch/providers'),
     t.source==='maze'?tm(path+(s.cast.length?'':'?append_to_response=credits')):null]);
    if(!live(s))return;
    const d=value(extra);
    if(d){
     s.d={...d,...s.d};
     if(!s.cast.length)s.cast=(d.credits?.cast||[]).filter(x=>x.name).map(c=>({source:'tmdb',name:c.name,role:c.character||'',id:c.id,image:tmImage(c.profile_path)}));
     if(!s.backdrop)s.backdrop=tmImage(d.backdrop_path,'w1280');
    }
    s.videos=(value(v)?.results||[]).filter(x=>x.site==='YouTube'&&['Trailer','Teaser'].includes(x.type)&&x.key).slice(0,6);
    s.providers=value(p)?.results?.CA;
   }
  }catch{s.failed=true}
  finally{
   if(live(s)){
    s.loading=false;
    if(s.tab==='episodes'&&!s.sub&&(s.expanded||!s.saved))paint();
    else catalogUpdate(s);
   }
  }
 }
 return {show,update,dispose,back,get open(){return !!state}};
})();
