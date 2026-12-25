
'use strict';
// Every device is cloud-only. Page preferences are temporary memory only.
const ephemeralPreferences=new Map();
const deviceStorage={getItem:k=>ephemeralPreferences.get(k)??null,setItem:(k,v)=>ephemeralPreferences.set(k,String(v)),removeItem:k=>ephemeralPreferences.delete(k)};
let endingDeviceSession=false;
const sessionAbort=new AbortController();
let noteOpenSequence=0,noteLoading=false,noteReadAbort=null,idleTimer=null,lastInteraction=Date.now();
const idleOptions=[1,5,10,15,30,0],requestedIdle=new URLSearchParams(location.search).get('idle');
let idleMinutes=requestedIdle!==null&&idleOptions.includes(Number(requestedIdle))?Number(requestedIdle):5;
function setIdleMinutes(value){
 const n=Number(value);if(!idleOptions.includes(n))return;idleMinutes=n;
 // Only the non-sensitive timeout option is retained in the URL.
 const u=new URL(location.href);if(n===5)u.searchParams.delete('idle');else u.searchParams.set('idle',String(n));history.replaceState(null,'',u.href);
 lastInteraction=Date.now();scheduleIdle();
}
function scheduleIdle(){
 clearTimeout(idleTimer);if(!idleMinutes||endingDeviceSession)return;
 idleTimer=setTimeout(checkIdle,Math.max(50,idleMinutes*60000-(Date.now()-lastInteraction)));
}
function checkIdle(){
 if(endingDeviceSession||!idleMinutes)return false;
 if(Date.now()-lastInteraction>=idleMinutes*60000){clearSession();return true}
 scheduleIdle();return false;
}
function markInteraction(){if(endingDeviceSession||checkIdle())return;lastInteraction=Date.now();scheduleIdle()}
function clearSession(){
 if(window.watchAccess?.kind==='full'){window.watchAccess.leave();return}
 if(endingDeviceSession)return;
 const u=new URL(location.href);u.searchParams.set('cleared','1');
 stopDeviceSession();
 for(const id of ['main','modalBody','modalTitle','modalNotice','actionStatus','nav','headerAction','cloudState','workspaceSync','currentSection']){const el=$(id);if(el)el.replaceChildren()}
 $('menuStrip').style.display='none';if($('modal').open)$('modal').close();if($('navigationDrawer').open)$('navigationDrawer').close();
 showClearedSession();location.replace(u.href);
}
function showClearedSession(){
 $('menuStrip').style.display='none';
 $('main').innerHTML='<section class="panel" style="max-width:460px;margin:12vh auto;padding:24px"><h2>Session cleared</h2><p class="muted">No library or note contents are loaded. Your Firebase records are unchanged.</p><button class="primary" type="button" onclick="resumeSession()">Resume</button></section>';
}
function resumeSession(){const u=new URL(location.href);u.searchParams.delete('cleared');location.replace(u.href)}

const $=id=>document.getElementById(id), KEY='watch-history-v1', CONFIG='watch-history-config-v1';
let db={items:{},deleted:{}},config={},view='library',filter='all',query='',sort='recent',activeId=null,searchSeq=0,cloud=null,unsub=null,user=null,syncError='',syncVerified=false,syncBusy=false,pendingWrites=0,syncLast='',installPrompt=null;
try{config=JSON.parse(deviceStorage.getItem(CONFIG)||'{}')}catch(e){} if(!config||typeof config!=='object'||Array.isArray(config))config={};
// Public Firebase web application configuration; access is enforced by Firebase Auth and Firestore rules.
config.firebase={"apiKey":"AIzaSyAElKsas-xDbhIys7fqWr6K8XivQ63km8Y","authDomain":"watch-history-31e22.firebaseapp.com","projectId":"watch-history-31e22","storageBucket":"watch-history-31e22.firebasestorage.app","messagingSenderId":"832131698577","appId":"1:832131698577:web:83e3fc7e0197bac8169430"};


const TMDB_SHARED_ID='settings-tmdb-catalogue';
function normalizeMovieKey(value){
 const key=String(value||'').trim().replace(/^Bearer\s+/i,'');
 return key.length<=2048&&/^(?:[a-fA-F0-9]{32}|[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(key)?key:'';
}
function readLegacyMovieKey(){
 if(window.watchAccess?.kind==='full')return '';
 try{return normalizeMovieKey(JSON.parse(window.localStorage.getItem(CONFIG)||'{}')?.tmdb)}catch{return ''}
}
function movieCredential(){
 const shared=db.items[TMDB_SHARED_ID];
 return normalizeMovieKey(config.tmdb)||normalizeMovieKey(shared?.credential);
}
let movieKeyBusy=false,movieKeyCheck='',movieSearchProblem='';
function movieErrorMessage(error){
 if(error?.status===401||error?.status===403)return 'TMDB rejected the key. Check or replace your credential in Settings.';
 if(error?.status===429)return 'TMDB rate limit reached. Try again later.';
 return 'TMDB could not be reached. Check the connection and try again.';
}
async function tmdbRequestWithKey(key,path,signal){
 if(!key)throw Error('TMDB key not set');
 const token=key.length>40;
 const url='https://api.themoviedb.org/3'+path+(token?'':(path.includes('?')?'&':'?')+'api_key='+encodeURIComponent(key));
 const response=await fetch(url,{headers:token?{Authorization:'Bearer '+key}:{},cache:'no-store',credentials:'omit',signal});
 if(!response.ok){const e=Error('TMDB request failed');e.status=response.status;throw e}
 return response.json();
}
function updateMovieCredentialStatus(){
 const status=$('tmdbSharedStatus'),input=$('tmdbKey');if(!status)return;
 const shared=normalizeMovieKey(db.items[TMDB_SHARED_ID]?.credential),key=movieCredential();
 status.textContent=movieKeyCheck||(movieKeyBusy?'Checking TMDB connection…':config.tmdb?(config.tmdb===shared?'Saved key loaded.': 'Key available for this session only.'):shared?'Shared movie key is loaded from Firebase.':!hasServerSnapshot?(syncError?'Firebase connection failed; cannot check saved key.':'Checking Firebase for your saved key…'):'No shared movie key found. Enter your TMDB key below.');
 if(input&&!input.value)input.placeholder=key?'Existing key loaded (hidden)':'Paste TMDB API key or read access token';
}
async function configureMovieKey(mode){
 if(movieKeyBusy||endingDeviceSession)return;
 const input=$('tmdbKey'),typed=input?.value?.trim(),key=typed?normalizeMovieKey(typed):movieCredential();
 if(!key){movieKeyCheck='Enter a valid TMDB API key (32 hexadecimal characters) or API read access token.';updateMovieCredentialStatus();return}
 if(mode==='shared'&&!hasServerSnapshot){movieKeyCheck='Connect to Firebase before saving the shared key.';updateMovieCredentialStatus();return}
 movieKeyBusy=true;movieKeyCheck='';updateMovieCredentialStatus();
 try{
  await tmdbRequestWithKey(key,'/configuration',sessionAbort.signal);
  if(endingDeviceSession)return;
  if(mode==='test'){
   movieKeyCheck='TMDB connection successful. '+(typed?'Select Use this session or Save key for all devices to activate it.':'Your loaded key works.');
   return;
  }
  if(mode==='shared'){
   const id=TMDB_SHARED_ID;
   const t={id,type:'catalogue-config',title:'Shared movie catalogue settings',credential:key,updatedAt:now()};
   if(!await recordUpdate(t,true)){movieKeyCheck='TMDB key works, but Firebase did not confirm the save. Your input has been kept.';return}
   if(endingDeviceSession)return;
   const prior=movieCredential();delete config.tmdb;refreshMovieCredential(prior);
   // Remove any old preference copy only after the replacement is saved online.
   try{window.localStorage.removeItem(CONFIG)}catch{}
   movieKeyCheck='TMDB connection successful. Key saved in Firebase for all devices.';
  }else{
   const prior=movieCredential();config.tmdb=key;refreshMovieCredential(prior);
   movieKeyCheck='TMDB connection successful. Key loaded for this session only; nothing was saved locally.';
  }
  movieSearchProblem='';searchCache.clear();if(input)input.value='';
 }catch(e){if(!endingDeviceSession)movieKeyCheck=movieErrorMessage(e)}
 finally{movieKeyBusy=false;if(!endingDeviceSession)updateMovieCredentialStatus()}
}
function saveSharedMovieCredential(){return configureMovieKey('shared')}
function refreshMovieCredential(previous){
  if(previous===movieCredential())return;
  searchCache.clear();
  if(repairNeedsKey&&movieCredential()){repairNeedsKey=false;repairRan=false;}
  if((view==='discover'||view==='library')&&query.trim()&&$('results'))queueSearch(query,activeCatalogueKind(),true);
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const safeUrl=v=>{try{let u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return ''}};
const now=()=>new Date().toISOString(),uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2), norm=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const localDT=(v=new Date())=>{let d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};const dateText=v=>v?new Date(v).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Date unknown';
const all=()=>Object.values(db.items).filter(t=>!t.trashedAt&&(t.type==='tv'||t.type==='movie')&&!disposableImportedTitle(t));const allNotes=()=>Object.values(db.items).filter(t=>!t.trashedAt&&t.type==='note');const episodes=t=>Object.values(t.seasons||{}).flatMap(s=>s.episodes||[]);
const today=()=>localDT().slice(0,10);const available=e=>e.watched||(!e.releaseUnknown&&(!e.airdate||e.airdate<=today()));
function releaseInfo(t){const list=episodes(t),watched=list.filter(e=>e.watched),released=list.filter(available),unwatched=released.filter(e=>!e.watched),latestSeason=Math.max(0,...watched.map(e=>e.season)),newIds=new Set(t.newEpisodeIds||[]),newSeasons=new Set(t.newSeasonNumbers||[]);const active=watched.length>0&&!['paused','dropped'].includes(t.status),nextSeason=active?Object.values(t.seasons||{}).filter(s=>s.number>latestSeason&&s.episodes.some(e=>available(e)&&!e.watched)&&list.filter(e=>e.season<s.number&&available(e)).every(e=>e.watched)).sort((a,b)=>a.number-b.number)[0]:null;const futureEpisodes=list.filter(e=>!available(e)&&e.airdate).sort((a,b)=>a.airdate.localeCompare(b.airdate));const premieres={...(t.seasonPremieres||{})};for(const e of list){if(e.airdate&&(!premieres[e.season]||e.airdate<premieres[e.season]))premieres[e.season]=e.airdate}const futurePremieres=Object.entries(premieres).filter(([n,d])=>typeof d==='string'&&d>today()).sort((a,b)=>a[1].localeCompare(b[1]));const lastWatched=watched.map(e=>e.watched?.at).filter(Boolean).sort().at(-1);const newEpisodes=active?unwatched.filter(e=>newIds.has(e.id)||newSeasons.has(e.season)||e.season===nextSeason?.number||(e.airdate&&lastWatched&&e.airdate>=lastWatched.slice(0,10))):[];return {newSeason:nextSeason?.number||null,newEpisodes:newEpisodes.length,newReleaseIds:newEpisodes.map(e=>e.id),nextPremiere:futurePremieres[0]||null,nextEpisode:futureEpisodes[0]||null}}
function info(t){let ep=episodes(t),watched=ep.filter(e=>e.watched),a=ep.filter(available),wa=a.filter(e=>e.watched),seasons=Object.values(t.seasons||{}),complete=seasons.filter(s=>s.episodes.length&&s.episodes.every(e=>e.watched)).length;let started=t.type==='movie'?!!t.movieWatched:watched.length>0;let allKnown=ep.length>0&&watched.length===ep.length,release=t.type==='tv'?releaseInfo(t):{};let ended=/^(ended|cancelled|canceled)$/i.test(t.catalogStatus||'');let done=t.type==='movie'?!!t.movieWatched:allKnown&&(t.source!=='maze'||ended)&&!release.nextPremiere;let next=ep.filter(e=>available(e)&&!e.watched).sort((a,b)=>a.season-b.season||a.number-b.number)[0];let status=done?'Completed':t.status==='dropped'?'Dropped':t.status==='paused'?'On hold':started?(next?'Watching':'Watched'):'Watchlist';let dates=[t.movieWatched?.at,...watched.map(e=>e.watched.at)].filter(Boolean).sort();return{total:ep.length,watched:watched.length,complete,seasons:seasons.length,status,next,last:dates.at(-1),started,done,upcoming:ep.filter(e=>!available(e)).length,...release}}
function displayAirdate(d){return new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}
function releaseHTML(i){if(!i)return '';let out=[];if(i.newSeason)out.push('<strong class="release-label">New season available · Season '+i.newSeason+'</strong>');else if(i.newEpisodes)out.push('<strong class="release-label">'+i.newEpisodes+(i.newEpisodes===1?' new episode available':' new episodes available')+'</strong>');if(i.nextPremiere)out.push('<div class="meta">Season '+esc(i.nextPremiere[0])+' premieres '+esc(displayAirdate(i.nextPremiere[1]))+'</div>');if(i.nextEpisode&&(!i.nextPremiere||i.nextEpisode.airdate!==i.nextPremiere[1]))out.push('<div class="meta">Next release: S'+i.nextEpisode.season+' E'+i.nextEpisode.number+' · '+esc(displayAirdate(i.nextEpisode.airdate))+'</div>');return out.join('')}
// Server-authoritative transactions; no persistent local queue.
let storageReady=false,storageQueue=Promise.resolve(),localSaving=0,localSaveError='',hasServerSnapshot=false;
let cloudRows=new Map(),serverGeneration=0,legacyCheckStarted=false,legacyStatus='';
function queueStorageTask(action){const job=storageQueue.then(action,action);storageQueue=job.catch(()=>{});return job}
function localRecordStamp(t,deleted=''){return new Date(Math.max(Date.now(),Math.max(Date.parse(t?.updatedAt)||0,Date.parse(deleted)||0)+1)).toISOString()}

function installCloudRows(rows){
 const previous=db,key=movieCredential();
 cloudRows=rows;db=WatchCloud.dataset(rows,previous,validRecord);
 const changed=Object.keys(previous.items).length!==Object.keys(db.items).length||Object.keys(previous.deleted).length!==Object.keys(db.deleted).length||Object.keys(db.items).some(id=>db.items[id]!==previous.items[id])||Object.keys(db.deleted).some(id=>db.deleted[id]!==previous.deleted[id]);
 if(changed)refreshMovieCredential(key);return changed;
}
async function mutateLibrary(action){
 if(!storageReady||!cloud||!hasServerSnapshot||navigator.onLine===false){const error='Connect to Firebase before saving or deleting. Your draft stays open.';notify(error);return {ok:false,error}}
 localSaving++;updateWorkspaceSync();
 try{return await queueStorageTask(async()=>{
  if(endingDeviceSession||!hasServerSnapshot||navigator.onLine===false)return {ok:false,error:'Firebase is not connected.'};
  const before=db,draft={items:Object.assign(Object.create(null),before.items),deleted:Object.assign(Object.create(null),before.deleted)};
  try{
   let value;db=draft;
   try{value=action(draft);if(value&&typeof value.then==='function')throw Error('Mutation must be synchronous')}finally{db=before}
   const edits=WatchCloud.changes(before,draft);
   if(!edits.length)return {ok:true,changed:false,value};
   const result=await cloud.rest.commit(new Map(cloudRows),edits);
   if(endingDeviceSession)return {ok:false,error:'Session ended'};
   const rows=new Map(cloudRows);
   for(const {id,record} of result.writes){if(record)rows.set(id,record);else rows.delete(id)}
   serverGeneration++;installCloudRows(rows);localSaveError='';syncError='';syncVerified=true;syncLast=now();
   if(result.fallback){legacyStatus='Deleted content erased. Old Firebase rules require an empty deletion marker until private deletion rules are published.';updateLegacyStatus()}
   return {ok:true,changed:true,value,fallback:result.fallback};
  }catch(e){if(!endingDeviceSession){db=before;localSaveError=e?.message||'Firebase save failed';notify('Not saved: '+localSaveError);scheduleSync(0)}return {ok:false,error:e?.message||'Firebase save failed'}}
 })}finally{localSaving--;if(!endingDeviceSession)updateSyncDisplay()}
}
async function deleteLocalRecord(id,expected){
 const result=await mutateLibrary(draft=>{
  if(draft.items[id]!==expected)throw Error('This item changed. Reopen it and try again.');
  delete draft.items[id];delete draft.deleted[id];
 });return result.ok;
}
// Status feedback is ordinary inline text, never a floating toast or native dialog.
function clearActionStatus(){const el=$('actionStatus');if(el){el.textContent='';el.classList.add('hidden')}}
function notify(s){
 if(endingDeviceSession)return;
 const inline=$('actionStatus'),inside=$('modalNotice'),target=$('modal').open&&inside?inside:inline;
 if(!target)return;
 target.textContent=String(s??'');target.classList.toggle('hidden',!target.textContent);
}

let saveReceipt=null;
function copyTitle(id){return JSON.parse(JSON.stringify(db.items[id]))}
async function save(t,{close=true,message='Changes'}={}){
  const id=t.id;
  if(!await recordUpdate(t,true))return false;
  if(close){await closeModal();view='library';query='';filter='all'}
  saveReceipt={id,at:db.items[id].updatedAt,message};render();if(activeId===id)renderDetail(id,true);notify(message+' saved online');return true;
}
function confirmSaveReceipt(){if(!saveReceipt||!syncVerified)return;const receipt=saveReceipt;saveReceipt=null;if(db.items[receipt.id]?.updatedAt===receipt.at)notify(receipt.message+' saved online')}

function poster(t){let url=safeUrl(t.poster);return url?`<img class="poster" src="${esc(url)}" alt="" loading="lazy" onerror="this.outerHTML='<span class=poster>▶</span>'">`:`<span class="poster" aria-hidden="true">${t.type==='movie'?'▰':'▶'}</span>`}
const navs=[['library','Library'],['discover','Search'],['history','History'],['statistics','Statistics'],['notepad','Notepad'],['calendar','Release calendar'],['collections','Collections'],['recommend','Recommendations'],['global','Global search'],['settings','Settings']];if(window.watchAccess?.kind==='full')navs.pop();let lastNavScroll=0,navScrollDirection=0,navScrollDistance=0,navHidden=false;
function showMenuStrip(){navHidden=false;$('menuStrip').classList.remove('scroll-hidden')}
function updateMenuOnScroll(){const y=Math.max(0,window.scrollY||0),delta=y-lastNavScroll;lastNavScroll=y;if(y<=100||$('navigationDrawer').open||$('modal').open){navScrollDistance=0;navScrollDirection=0;showMenuStrip();return}if(!delta)return;const direction=Math.sign(delta);if(direction!==navScrollDirection){navScrollDirection=direction;navScrollDistance=0}navScrollDistance+=Math.abs(delta);if(direction>0&&navScrollDistance>=24&&!navHidden){navHidden=true;$('menuStrip').classList.add('scroll-hidden')}else if(direction<0&&navScrollDistance>=12&&navHidden){showMenuStrip()}}
window.addEventListener('scroll',updateMenuOnScroll,{passive:true});
function openNavigation(){showMenuStrip();const d=$('navigationDrawer');if(d.open)return;d.showModal();$('menuToggle').setAttribute('aria-expanded','true');$('nav').querySelector('button.active')?.focus()}
function closeNavigation(){const d=$('navigationDrawer');if(d.open)d.close();$('menuToggle').setAttribute('aria-expanded','false')}
$('navigationDrawer').addEventListener('close',()=>$('menuToggle').setAttribute('aria-expanded','false'));
let navBackdropStart=false;
function outsideNavigation(e){const d=$('navigationDrawer'),r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)}
$('navigationDrawer').addEventListener('pointerdown',e=>{navBackdropStart=outsideNavigation(e)});
$('navigationDrawer').addEventListener('pointercancel',()=>{navBackdropStart=false});
$('navigationDrawer').addEventListener('click',e=>{if(navBackdropStart&&outsideNavigation(e))closeNavigation();navBackdropStart=false});
function go(v){if(v==='settings'&&window.watchAccess?.kind==='full')return;if(endingDeviceSession)return;clearActionStatus();closeNavigation();cancelSearch();filtersExpanded=false;savedTitleSearch.tv=savedTitleSearch.movie='';view=v;query='';render();showMenuStrip();window.scrollTo(0,0);lastNavScroll=0;navScrollDistance=0;navScrollDirection=0;if(v==='notepad')scheduleSync(0)}
function old_render(){$('nav').innerHTML=navs.map(([v,label])=>`<button class="${view===v?'active':''}" ${view===v?'aria-current="page"':''} onclick="go('${v}')"><span>${label}</span><span class="nav-chevron" aria-hidden="true">›</span></button>`).join('');$('currentSection').textContent=navs.find(([v])=>v===view)?.[1]||'Library';$('cloudState').textContent=cloudStatus();if(view==='library')renderLibrary();else if(view==='discover')renderDiscover();else if(view==='history')renderHistory();else if(view==='statistics')renderStatistics();else if(view==='notepad')renderNotepad();else renderSettings()}
function syncPanel(){
 if(localSaveError)return '<div class="panel" role="alert"><strong>Cloud save failed</strong><p class="error">'+esc(localSaveError)+'</p></div>';
 if(!hasServerSnapshot||syncError||navigator.onLine===false)return '<div class="panel" role="status"><strong>'+esc(cloudStatus())+'</strong>'+(syncError?'<p class="error">'+esc(syncError)+'</p>':'')+(/permission/i.test(syncError)?'<button onclick="secureSignIn()">Sign in with Google</button>':'')+'</div>';
 return '';
}
/* Keep cloud-dependent library screens hidden until the actual server snapshot
   arrives, including an empty but successfully loaded library. No local cache. */
function watchLoadingContents(){
 const offline=navigator.onLine===false,failed=!!syncError,permission=failed&&/permission|unauthoriz|access denied/i.test(syncError);
 if(offline||failed){
  const title=offline?'You are offline':permission?'Sign in to your library':'Could not load your library';
  const message=offline?'Reconnect to the internet to load your saved titles.':permission?'Sign in with your authorized Google account to access your library.':'Your library is temporarily unavailable. Your saved records have not been cleared.';
  return '<div class="watch-loading-inner" role="status"><h2>'+title+'</h2><p class="muted">'+message+'</p><div class="row watch-loading-actions">'+(permission?'<button type="button" class="primary" onclick="secureSignIn()">Sign in with Google</button>':'')+'<button type="button" class="ghost" onclick="retryWatchLibrary()">Retry</button><button type="button" class="ghost" onclick="go(\'settings\')">Settings</button></div></div>';
 }
 return '<div class="watch-loading-inner" role="status" aria-live="polite"><span class="watch-loading-spinner" aria-hidden="true"></span><h2>Loading your library…</h2><p class="muted">Connecting to your saved titles.</p></div>';
}
function renderWatchLoading(){
 const label=view==='recommend'?'Recommendations':'Library';
 $('main').innerHTML=renderPageHeader('',label,'')+'<section id="watchLoading" class="watch-loading">'+watchLoadingContents()+'</section>';
}
function refreshWatchLoading(){
 const el=$('watchLoading');if(!el||endingDeviceSession)return;
 if(view!=='library'&&view!=='recommend')return;
 if(hasServerSnapshot){render();return}
 const next=watchLoadingContents();if(el.innerHTML!==next)el.innerHTML=next;
}
function retryWatchLibrary(){
 if(endingDeviceSession)return;
 if(navigator.onLine===false){refreshWatchLoading();return}
 syncError='';refreshWatchLoading();scheduleSync(0);
}

function updateSyncDisplay(){refreshWatchLoading();const n=$('cloudState');if(n)n.textContent=cloudStatus();const p=$('librarySync');if(p)p.innerHTML=syncPanel();const q=$('settingsSync');if(q)q.innerHTML=syncPanel();const nps=$('notepadSync');if(nps)nps.innerHTML=syncPanel();updateMovieCredentialStatus();updateWorkspaceSync()}
function renderPageHeader(k,title,sub,action=''){$('headerAction').innerHTML=action;return `<h1 class="sr-only">${esc(title)}</h1>`}
const libraryFilters=[
['all','All titles','Every saved title'],
['tv','TV shows','Television series only'],
['movie','Movies','Movies only'],
['Watching','Continue Watching','Started shows with released episodes left to watch'],
['Watched','Watched','No released episodes left to watch'],
['Completed','Completed','Finished movies and fully watched ended series'],
['new','New Releases','Newly available unwatched episodes or seasons of started shows'],
['Watchlist','Watchlist','Saved, not started yet'],
['On hold','On hold','Temporarily paused'],
['Dropped','Dropped','Not planning to continue']
];
let filtersExpanded=false;
function setFiltersExpanded(open){filtersExpanded=!!open;const panel=$('filters');const toggle=$('filterToggle');if(panel)panel.classList.toggle('hidden',!filtersExpanded);if(toggle){toggle.setAttribute('aria-expanded',String(filtersExpanded));toggle.querySelector('.filter-chevron').textContent=filtersExpanded?'−':'+'}}
function selectLibraryFilter(v){if(!libraryFilters.some(([key])=>key===v))return;filter=v;filtersExpanded=false;renderLibrary();$('filterToggle')?.focus({preventScroll:true})}
function filterPanelHTML(){const active=libraryFilters.find(([v])=>v===filter)||libraryFilters[0];return `<div class="filter-panel" id="filterPanel"><button class="filter-toggle" id="filterToggle" type="button" aria-expanded="${filtersExpanded}" aria-controls="filters" onclick="setFiltersExpanded(!filtersExpanded)"><span class="filter-toggle-title"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>Filters</span><span class="filter-current">${esc(active[1])}</span><span class="filter-chevron" aria-hidden="true">${filtersExpanded?'−':'+'}</span></button><div class="tabs filter-options ${filtersExpanded?'':'hidden'}" id="filters" role="group" aria-label="Library filters">${libraryFilters.map(([v,l,desc])=>`<button type="button" class="${filter===v?'active':''}" aria-pressed="${filter===v}" onclick="selectLibraryFilter('${v}')"><span class="filter-name">${esc(l)}</span><span class="filter-desc">${esc(desc)}</span></button>`).join('')}</div></div>`}
function old_renderLibrary(){let a=all(),s=a.map(info),releaseCount=s.filter(i=>i.newSeason||i.newEpisodes).length;$('main').innerHTML=renderPageHeader('Your collection','Library','Find anything you have watched or want to watch.',`<button class="primary" onclick="go('discover')">+ Add title</button>`)+`<div id="librarySync">${syncPanel()}</div><div class="watching-summary"><button class="watching-shortcut all-titles-shortcut" aria-label="All titles: ${a.length}" onclick="query='';selectLibraryFilter('all')"><span class="watching-count">${a.length}</span><span class="watching-summary-text"><strong>All titles</strong><span class="meta">Movies and TV shows</span></span><span class="nav-chevron" aria-hidden="true">›</span></button><button class="watching-shortcut ${filter==='Watching'?'summary-selected':''}" aria-label="Continue Watching: ${s.filter(i=>i.status==='Watching').length} shows" onclick="collectionFilter='';query='';selectLibraryFilter('Watching')"><span class="watching-count">${s.filter(i=>i.status==='Watching').length}</span><span class="watching-summary-text"><strong>Continue Watching</strong><span class="meta">Unfinished shows with episodes left to watch</span></span><span class="nav-chevron" aria-hidden="true">›</span></button></div><div class="toolbar"><form id="libraryCatalogueForm" class="library-catalogue-form" onsubmit="event.preventDefault();libraryQueryChange(true)"><input id="librarySearch" type="search" autocomplete="off" spellcheck="false" placeholder="Search all movies and TV shows…" aria-label="Search all movies and TV shows" value="${esc(query)}" oninput="libraryQueryChange()"><select id="libraryCatalogueType" aria-label="Search media type" onchange="librarySearchKind=this.value;libraryQueryChange(true)"><option value="both">All titles</option><option value="tv">TV shows</option><option value="movie">Movies</option></select><button class="primary" type="submit">Search</button></form><select id="librarySort" aria-label="Sort library" onchange="sort=this.value;renderCards()"><option value="recent" ${sort==='recent'?'selected':''}>Recently watched</option><option value="title" ${sort==='title'?'selected':''}>Title A–Z</option><option value="added" ${sort==='added'?'selected':''}>Recently added</option></select></div>${filterPanelHTML()}<div id="results" class="library-catalogue-results" aria-live="polite" hidden></div><div id="cards"></div>`;renderCards()}
function old_renderStatistics(){const titles=all(),tv=titles.filter(t=>t.type==='tv'),movies=titles.filter(t=>t.type==='movie'),shows=tv.map(t=>({t,i:info(t)})),watched=shows.reduce((n,x)=>n+x.i.watched,0),total=shows.reduce((n,x)=>n+x.i.total,0),seasons=shows.reduce((n,x)=>n+x.i.complete,0);$('main').innerHTML=renderPageHeader('Your progress','Statistics','Detailed viewing totals, available whenever you want them.')+`<div class="stats"><div class="stat"><b>${watched}</b><span>Episodes watched</span></div><div class="stat"><b>${seasons}</b><span>Seasons completed</span></div><div class="stat"><b>${movies.filter(t=>t.movieWatched).length}</b><span>Movies watched</span></div><div class="stat"><b>${shows.filter(x=>x.i.done).length}</b><span>Completed TV shows</span></div></div><div class="panel"><h3>TV show progress</h3><p class="muted">${watched} of ${total} catalogue episodes watched (including upcoming episodes in the total).</p>${shows.length?shows.sort((a,b)=>a.t.title.localeCompare(b.t.title)).map(({t,i})=>`<button class="progress-row" onclick="openDetail('${esc(t.id)}')"><span><strong>${esc(t.title)}</strong><span class="meta progress-meta">${i.complete}/${i.seasons} seasons · ${i.watched}/${i.total} episodes</span><span class="bar"><i style="width:${i.total?i.watched/i.total*100:0}%"></i></span></span><span class="meta">${esc(i.status)}</span></button>`).join(''):'<p class="muted">No TV shows saved yet.</p>'}</div>`}
function old_renderCards(){let a=all().filter(t=>{let i=info(t);return(!query||norm([t.title,t.year,...(t.aliases||[])].join(' ')).includes(norm(query)))&&(filter==='all'||filter===t.type||filter===i.status||(filter==='Completed'&&i.done)||(filter==='new'&&(i.newSeason||i.newEpisodes)))});a.sort((x,y)=>(filter==='Watching'?(Number(!!(info(y).newSeason||info(y).newEpisodes))-Number(!!(info(x).newSeason||info(x).newEpisodes))):0)||(sort==='title'?x.title.localeCompare(y.title):sort==='added'?String(y.addedAt).localeCompare(String(x.addedAt)):String(info(y).last||y.addedAt||'').localeCompare(String(info(x).last||x.addedAt||''))));$('cards').innerHTML=a.length?`<div class="grid">${a.map(t=>{let i=info(t);return `<button class="card" onclick="openDetail('${esc(t.id)}')">${poster(t)}<div><h3>${esc(t.title)}</h3><div class="meta">${t.type==='movie'?'Movie':'TV show'}${t.year?' · '+esc(t.year):''}</div><span class="tag ${i.started?'':'neutral'}">${i.status}</span>${t.type==='tv'&&filter==='new'?releaseHTML(i):t.type==='tv'&&filter==='Watching'&&(i.newSeason||i.newEpisodes)?`<strong class="release-label">${i.newSeason?'New season available · Season '+i.newSeason:i.newEpisodes+(i.newEpisodes===1?' new episode available':' new episodes available')}</strong>`:''}<div class="meta">${i.last?'Last: '+esc(dateText(i.last)):i.started?'Watched · date unknown':'Not watched yet'}</div></div></button>`}).join('')}</div>`:`<div class="empty"><h3>${filter==='new'&&!query?'No new releases right now':filter==='Watching'&&!query?'Nothing to watch right now':all().length?'No matching titles':'Your library is ready'}</h3><p>${filter==='new'&&!query?'New episodes and seasons of your started shows appear here when released.':filter==='Watching'&&!query?'Shows you have started will return here when new episodes are available.':all().length?'Try a different search or filter.':'Search for a show or movie to start tracking.'}</p>${all().length?'':'<button class="primary" onclick="go(\'discover\')">Find a title</button>'}</div>`}
function renderDiscover(){cancelSearch();$('main').innerHTML=renderPageHeader('Find and add','Search','Start typing a title to see suggestions.')+`<div class="panel"><form id="searchForm" class="row"><input class="grow" id="catalogQuery" type="search" autocomplete="off" spellcheck="false" placeholder="Search a movie or TV show…" aria-label="Title search" value="${esc(query)}"><select id="catalogType" aria-label="Media type" style="width:auto"><option value="both">All</option><option value="tv">TV shows</option><option value="movie">Movies</option></select></form><p class="notice">Suggestions update as you type. Movie search uses the shared TMDB key in Settings.</p><button class="ghost" onclick="manual()">+ Add manually</button></div><div id="results" aria-live="polite"><p class="muted">Type a title to find suggestions.</p></div>`;const input=$('catalogQuery'),type=$('catalogType');type.value=searchKind;const run=immediate=>{searchKind=type.value;queueSearch(input.value,searchKind,immediate)};input.addEventListener('input',()=>run(false));type.addEventListener('change',()=>run(true));$('searchForm').onsubmit=e=>{e.preventDefault();run(true)};if(query.trim())run(true)}
async function getJSON(url,opts){let r=await fetch(url,opts);if(!r.ok)throw Error('Catalogue returned '+r.status);return r.json()}
function tmdb(path){let k=movieCredential();return getJSON('https://api.themoviedb.org/3'+path,{headers:k.length>40?{Authorization:'Bearer '+k}:{}})}
async function tget(path){let k=movieCredential();if(!k)throw Error('TMDB key not set');return k.length>40?tmdb(path):getJSON('https://api.themoviedb.org/3'+path+(path.includes('?')?'&':'?')+'api_key='+encodeURIComponent(k))}
let currentResults=[];function match(t){return all().find(x=>x.id===t.id||x.type===t.type&&(x.source&&x.source===t.source&&x.externalId!=null&&t.externalId!=null&&String(x.externalId)===String(t.externalId)||norm(x.title)===norm(t.title)&&(!x.year||!t.year||String(x.year)===String(t.year))))}
let searchKind='both',librarySearchKind='both',searchTimer=null,searchController=null,searchCache=new Map(),moviePage=0,movieTotalPages=0,catalogueSearching=false,lastCatalogueFailure=false;
function cancelSearch(){catalogueSearching=false;searchSeq++;if(searchTimer!==null)clearTimeout(searchTimer);searchTimer=null;if(searchController)searchController.abort();searchController=null}
function titleRank(t,n){const a=norm(t.title);return a===n?0:a.startsWith(n)?1:a.split(' ').some(x=>x.startsWith(n))?2:a.includes(n)?3:4}
function ownMatches(q,kind){const n=norm(q);return n?all().filter(t=>norm([t.title,...(t.aliases||[])].join(' ')).includes(n)&&(kind==='both'||kind===t.type)).sort((a,b)=>titleRank(a,n)-titleRank(b,n)||a.title.localeCompare(b.title)):[]}
function activeCatalogueKind(){return view==='library'?librarySearchKind:searchKind}
function setLibrarySearchMode(on){
  if(view!=='library')return;
  const root=$('main');
  for(const el of [ $('cards'),$('filterPanel'),$('librarySort'),root?.querySelector('.up-library-controls') ])if(el)el.hidden=on;
  if($('results'))$('results').hidden=!on;
}
function libraryQueryChange(immediate=false){
  const input=$('librarySearch');if(!input)return;
  librarySearchKind=$('libraryCatalogueType')?.value||'both';
  queueSearch(input.value,librarySearchKind,immediate);
}
function ownResultsHTML(q,kind){
  const own=ownMatches(q,kind);
  return own.length?'<div class="panel catalogue-match-panel"><h3>Already in your library <span class="meta">('+own.length+')</span></h3>'+own.map(t=>resultHTML(t,true)).join('')+'</div>':'';
}
function queueSearch(q,kind,immediate=false){
  cancelSearch();query=String(q||'').trim();currentResults=[];moviePage=movieTotalPages=0;lastCatalogueFailure=false;
  const el=$('results');if(!el)return;
  if(view==='library')setLibrarySearchMode(!!query);
  if(!query){el.innerHTML='<p class="muted">Type a title to find suggestions.</p>';if(view==='library')renderCards();return}
  catalogueSearching=true;
  el.innerHTML=ownResultsHTML(query,kind)+'<p class="muted" role="status">Searching the online catalogue…</p>';
  const value=query,seq=searchSeq;
  if(immediate)discover(value,kind,seq);else searchTimer=setTimeout(()=>{searchTimer=null;discover(value,kind,seq)},300);
}
function mazeResult(s){return {id:'maze-'+s.id,source:'maze',externalId:s.id,type:'tv',title:s.name,year:s.premiered?.slice(0,4)||'',poster:s.image?.medium||'',aliases:[],genres:s.genres||[],catalogStatus:s.status,runtime:s.averageRuntime||s.runtime||0,sourceUrl:s.url}}
function movieResult(s){return {id:'tmdb-movie-'+s.id,source:'tmdb',externalId:s.id,type:'movie',title:s.title,year:s.release_date?.slice(0,4)||'',releaseDate:s.release_date||'',poster:s.poster_path?'https://image.tmdb.org/t/p/w342'+s.poster_path:'',aliases:s.original_title?[s.original_title]:[],sourceUrl:'https://www.themoviedb.org/movie/'+s.id}}
function searchAlive(seq){return seq===searchSeq&&(view==='discover'||view==='library'&&!!query.trim())&&!!$('results')}
function catalogueStatus(t){
  if(!t)return {label:'Not in your library',cls:'new'};
  const i=info(t);
  if(t.type==='movie'&&t.movieWatched)return {label:'Watched',cls:'done'};
  if(i.done||i.status==='Completed')return {label:'Completed',cls:'done'};
  if(i.status==='Watching')return {label:'Currently watching',cls:'progress'};
  if(i.status==='Watched')return {label:'Caught up · watched released episodes',cls:'done'};
  if(i.status==='On hold'||i.status==='Dropped')return {label:i.status+(i.started?' · previously watched':' · not started'),cls:'paused'};
  return {label:'Watchlist · not watched yet',cls:'saved'};
}
function renderSuggestions(q,kind,failed=false){
  catalogueSearching=false;lastCatalogueFailure=failed;
  const n=norm(q);currentResults=[...new Map(currentResults.map(t=>[t.id,t])).values()].sort((a,b)=>titleRank(a,n)-titleRank(b,n));
  const ids=new Set(ownMatches(q,kind).map(t=>t.id));
  const results=currentResults.map((t,i)=>({t,i})).filter(({t})=>!ids.has(match(t)?.id));
  const extra=kind==='tv'?'':!movieCredential()?'<p class="notice">'+(hasServerSnapshot?'No movie key is saved. Open Settings to enter your TMDB key.':'Checking Firebase for the saved movie key…')+' <button class="ghost" onclick="go(\'settings\')">Movie settings</button></p>':movieSearchProblem?'<p class="error">'+esc(movieSearchProblem)+' <button class="ghost" onclick="go(\'settings\')">Movie settings</button></p>':'';
  const note='<p id="catalogueSyncNote" class="notice" '+(syncVerified?'hidden':'')+'>Library statuses reflect your locally available records. Online synchronization has not yet been confirmed.</p>';
  const group=(kind,label)=>{const items=results.filter(({t})=>t.type===kind);return items.length?'<section class="panel catalogue-match-panel"><h3>'+label+' <span class="meta">('+items.length+')</span></h3>'+items.map(({t,i})=>resultHTML(t,false,i)).join('')+(kind==='movie'&&moviePage<movieTotalPages?'<button class="ghost" onclick="loadMoreMovies(this)">More movie results</button>':'')+'</section>':''};
  $('results').innerHTML=note+ownResultsHTML(q,kind)+'<div class="catalogue-online-groups">'+group('tv','TV show catalogue')+group('movie','Movie catalogue')+'</div>'+(!results.length?'<p class="muted">No additional catalogue matches. Try another spelling or add manually.</p>':'')+(moviePage<movieTotalPages&&!results.some(({t})=>t.type==='movie')?'<button class="ghost" onclick="loadMoreMovies(this)">More movie results</button>':'')+extra+(failed?'<p class="error">Some catalogue results could not be loaded. Press Search or Enter to retry.</p>':'')+'<div class="row catalogue-end"><button class="ghost" onclick="manual()">+ Add manually</button>'+(view==='library'?'<button class="ghost" onclick="clearLibraryCatalogue()">Back to library</button>':'')+'</div>';
}
function clearLibraryCatalogue(){if(view!=='library')return;const input=$('librarySearch');if(input)input.value='';queueSearch('',librarySearchKind,true)}
function refreshActiveSearchResults(){
  if((view==='library'||view==='discover')&&query.trim()&&$('results')&&!catalogueSearching)renderSuggestions(query,activeCatalogueKind(),lastCatalogueFailure);
}
async function movieSearch(q,page,signal){
 const key=movieCredential();if(!key)return {results:[],total_pages:0};
 try{const result=await tmdbRequestWithKey(key,'/search/movie?include_adult=false&query='+encodeURIComponent(q)+'&page='+page,signal);movieSearchProblem='';return result}
 catch(e){if(!signal?.aborted&&!endingDeviceSession)movieSearchProblem=movieErrorMessage(e);throw e}
}
async function discover(q,kind,seq=searchSeq){if(!searchAlive(seq)||!q)return;const key=kind+'|'+q.toLowerCase()+'|'+(movieCredential()?'movies':'tv'),cached=searchCache.get(key);if(cached&&Date.now()-cached.at<120000){currentResults=cached.results.slice();moviePage=cached.page;movieTotalPages=cached.pages;renderSuggestions(q,kind);return}const controller=new AbortController();searchController=controller;const jobs=[];if(kind!=='movie')jobs.push(getJSON('https://api.tvmaze.com/search/shows?q='+encodeURIComponent(q),{signal:controller.signal}).then(a=>({results:a.map(({show})=>mazeResult(show))})));if(kind!=='tv'&&movieCredential())jobs.push(movieSearch(q,1,controller.signal).then(a=>({results:a.results.map(movieResult),page:1,pages:Math.min(a.total_pages||0,500)})));const res=await Promise.allSettled(jobs);if(!searchAlive(seq)||controller.signal.aborted)return;currentResults=[];moviePage=movieTotalPages=0;for(const r of res)if(r.status==='fulfilled'){currentResults.push(...r.value.results);if(r.value.page){moviePage=r.value.page;movieTotalPages=r.value.pages}}const failed=res.some(r=>r.status==='rejected');if(!failed){searchCache.set(key,{at:Date.now(),results:currentResults.slice(),page:moviePage,pages:movieTotalPages});if(searchCache.size>60)searchCache.delete(searchCache.keys().next().value)}renderSuggestions(q,kind,failed)}
async function loadMoreMovies(button){const seq=searchSeq,q=query,kind=activeCatalogueKind(),page=moviePage+1;if(page>movieTotalPages)return;button.disabled=true;try{const result=await movieSearch(q,page,searchController?.signal);if(!searchAlive(seq))return;moviePage=page;currentResults.push(...result.results.map(movieResult));renderSuggestions(q,kind)}catch(e){if(searchAlive(seq)){button.disabled=false;notify('Could not load more results. Try again.')}}}
const bulkWatchBusy=new Set();
function bulkWatchEligible(t,e){
  return !e.watched&&available(e)&&(t.source!=='maze'||!!e.airdate);
}
function canBulkWatch(t){
  if(t.type==='movie')return !t.movieWatched;
  return episodes(t).some(e=>bulkWatchEligible(t,e))||(!episodes(t).length&&(t.source==='maze'||t.catalogueLookup));
}
function markReleasedEpisodes(t,stamp){
  let count=0;
  for(const e of episodes(t))if(bulkWatchEligible(t,e)){e.watched={at:stamp};count++}
  if(count){
    const remaining=episodes(t).filter(e=>!e.watched);
    const ids=new Set(remaining.map(e=>e.id)),seasons=new Set(remaining.map(e=>e.season));
    if(Array.isArray(t.newEpisodeIds))t.newEpisodeIds=t.newEpisodeIds.filter(id=>ids.has(id));
    if(Array.isArray(t.newSeasonNumbers))t.newSeasonNumbers=t.newSeasonNumbers.filter(n=>seasons.has(n));
    t.status='watchlist';
  }
  return count;
}
function watchedActionHTML(t,i,saved=false){
  const label=t.type==='movie'?'Watched':'Watched all episodes';
  return '<button type="button" class="ghost bulk-watched-button" '+(saved?'data-id="'+esc(t.id)+'" onclick="markSavedWatched(this.dataset.id,this)"':'data-index="'+Number(i)+'" onclick="markResultWatched(+this.dataset.index,this)"')+' title="'+(t.type==='movie'?'Save as watched today':'Mark all released episodes across every season watched; future episodes remain unwatched')+'">'+label+'</button>';
}
function markResultWatched(i,button){
  const t=currentResults[i];if(t)return markTitleWatched(t,button);
}
function markSavedWatched(id,button){
  const t=db.items[id];if(t&&!t.trashedAt)return markTitleWatched(t,button);
}
async function markTitleWatched(candidate,button){
  const key=candidate.id;if(bulkWatchBusy.has(key))return;
  const existing=match(candidate);
  if(!existing&&(db.items[key]?.trashedAt||db.deleted[key]))return notify('This title was previously removed.');
  bulkWatchBusy.add(key);
  const originalLabel=button?.textContent;
  if(button){button.disabled=true;button.textContent='Saving…'}
  try{
    let show=null,list=null,catalogueError=false,movieDetails=null;
    let source=existing||candidate;
    if(source.type==='tv'&&source.catalogueLookup){await hydrateOneExtra(source.id,true);source=db.items[source.id];if(!source||source.trashedAt)return notify('Title was removed or already exists. Refresh the library.');if(source.catalogueLookup)return notify('Episode catalogue not matched yet. Try again when online.');if(extraMetadataDirty){extraMetadataDirty=false;scheduleSync(0)}}
    if(source.type==='tv'&&source.source==='maze'){
      try{
        show=await getJSON('https://api.tvmaze.com/shows/'+encodeURIComponent(source.externalId)+'?embed=episodes');
        list=show?._embedded?.episodes;
        if(!Array.isArray(list)||!list.length||Number(show.id)!==Number(source.externalId)||norm(show.name)!==norm(source.title)&&!existing)throw Error('Episode catalogue unavailable');
      }catch(e){show=null;list=null;catalogueError=true}
    }else if(!existing&&source.type==='movie'&&source.source==='tmdb'&&movieCredential()){
      try{movieDetails=await tget('/movie/'+encodeURIComponent(source.externalId))}catch{}
    }
    // Re-read the live record after catalogue requests so existing progress and notes survive.
    const latest=match(candidate);
    if(!latest&&(existing||db.items[key]?.trashedAt||db.deleted[key]))return notify('Title was removed while loading. Nothing changed.');
    let t=latest?copyTitle(latest.id):{...candidate,seasons:{},addedAt:now(),rating:'',notes:'',status:'watchlist'};
    if(movieDetails&&!latest){
      t.runtime=movieDetails.runtime||0;t.releaseDate=movieDetails.release_date||t.releaseDate||'';
      t.genres=(movieDetails.genres||[]).map(x=>x.name);
    }
    if(t.type==='tv'&&list&&t.source==='maze'&&Number(t.externalId)===Number(show.id))applyCatalogue(t,show,list,null,!!latest);
    const stamp=now();let count=0;
    if(t.type==='movie'){
      if(t.movieWatched)return notify('Already marked watched');
      t.movieWatched={at:stamp};t.status='watchlist';count=1;
    }else{
      if(!episodes(t).length)return notify('Episode list unavailable. Try again when online, or add episode details manually.');
      count=markReleasedEpisodes(t,stamp);
      if(!count)return notify('No additional released episodes to mark watched.');
    }
    if(!await recordUpdate(t,true))return;
    saveReceipt={id:t.id,at:db.items[t.id].updatedAt,message:t.type==='movie'?'Movie viewing history':'Episode progress'};
    if((view==='library'||view==='discover')&&query.trim()&&$('results')){
      refreshActiveSearchResults();
    }else if(['library','history','statistics','recommend','calendar'].includes(view))render();
    if(activeId===t.id&&$('modal').open)renderDetail(t.id,true);
    notify(t.type==='movie'?'Movie marked watched on this device':count+' released episode'+(count===1?'':'s')+' marked watched'+(catalogueError?' from saved catalogue':'')+' on this device');
  }catch(e){notify('Could not save viewing progress. Please try again.')}
  finally{bulkWatchBusy.delete(key);if(button){button.disabled=false;button.textContent=originalLabel}}
}
// Read-only catalogue previews, independent of saved viewing records.
function previewPlainText(value){
 return String(value||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|lt|gt|quot|#39|apos);/gi,m=>({'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'",'&apos;':"'"})[m.toLowerCase()]||m).replace(/\s+/g,' ').trim();
}
async function fetchCataloguePreview(t,signal){
 const key=movieCredential(),external=String(t.externalId??''),validId=/^\d+$/.test(external),kind=t.type==='movie'?'movie':'tv';
 let d={},cast=[],seasons=[],tmId=null,videos=[],providers=null,castUnavailable=false,detailUnavailable=false;
 const maze=path=>getJSON('https://api.tvmaze.com/shows/'+external+path,{cache:'no-store',signal});
 const tm=path=>tmdbRequestWithKey(key,path,signal);
 const value=r=>r.status==='fulfilled'?r.value:null;
 if(t.source==='maze'&&validId){
  const result=await Promise.allSettled([maze(''),maze('/cast'),maze('/seasons')]);
  d=value(result[0])||{};detailUnavailable=result[0].status==='rejected';castUnavailable=result[1].status==='rejected';
  cast=(value(result[1])||[]).map(x=>({name:x.person?.name,role:x.character?.name,image:x.person?.image?.medium}));
  seasons=(value(result[2])||[]).map(x=>({number:x.number,count:x.episodeOrder,year:x.premiereDate?.slice(0,4)}));
  if(key&&d.externals?.imdb&&!signal?.aborted){try{const f=await tm('/find/'+encodeURIComponent(d.externals.imdb)+'?external_source=imdb_id');tmId=f.tv_results?.[0]?.id||null}catch{}}
 }else if(t.source==='tmdb'&&validId&&key){
  tmId=external;
  const result=await Promise.allSettled([tm('/'+kind+'/'+external),tm('/'+kind+'/'+external+'/credits')]);
  d=value(result[0])||{};detailUnavailable=result[0].status==='rejected';castUnavailable=result[1].status==='rejected';
  cast=(value(result[1])?.cast||[]).map(x=>({name:x.name,role:x.character,image:x.profile_path?'https://image.tmdb.org/t/p/w185'+x.profile_path:''}));
  seasons=(d.seasons||[]).filter(x=>x.season_number>0).map(x=>({number:x.season_number,count:x.episode_count,year:x.air_date?.slice(0,4)}));
 }else{detailUnavailable=true;castUnavailable=true}
 if(tmId&&key&&!signal?.aborted){
  const path='/'+kind+'/'+encodeURIComponent(tmId);
  const results=await Promise.allSettled([tm(path+'/videos'),tm(path+'/watch/providers')]);
  videos=(value(results[0])?.results||[]).filter(x=>x.site==='YouTube'&&['Trailer','Teaser'].includes(x.type)&&x.key).slice(0,5);
  providers=value(results[1])?.results?.CA||null;
 }
 const genres=(Array.isArray(d.genres)?d.genres:(t.genres||[])).map(g=>typeof g==='string'?g:g?.name).filter(Boolean);
 return {detail:d,cast:cast.filter(c=>c.name).slice(0,36),seasons,genres,videos,providers,castUnavailable,detailUnavailable};
}
function cataloguePreviewHTML(t,p){
 const d=p.detail,summary=previewPlainText(d.summary||d.overview||t.overview),runtime=d.averageRuntime||d.runtime||d.episode_run_time?.[0]||t.runtime;
 const date=d.premiered||d.release_date||d.first_air_date||t.releaseDate||t.year||'',status=d.status||t.catalogStatus||'',rating=d.rating?.average??(d.vote_count>0?d.vote_average:null),network=d.network?.name||d.webChannel?.name||d.networks?.[0]?.name;
 const bits=[date?['Released',date]:null,status?['Status',status]:null,runtime?['Runtime',runtime+' min']:null,typeof rating==='number'&&rating>0?['Catalogue rating',rating.toFixed(1)+' / 10']:null,network?['Network',network]:null,p.genres.length?['Genres',p.genres.join(' · ')]:null].filter(Boolean);
 const cast=p.cast.map(c=>'<div class="preview-cast-card">'+(safeUrl(c.image)?'<img loading="lazy" class="preview-cast-photo" src="'+esc(safeUrl(c.image))+'" alt="">':'')+'<div><strong>'+esc(c.name)+'</strong>'+(c.role?'<div class="meta">'+esc(c.role)+'</div>':'')+'</div></div>').join('');
 const seasons=p.seasons.length?'<section class="panel"><h3>Seasons ('+p.seasons.length+')</h3><div class="preview-season-list">'+p.seasons.map(s=>'<div><strong>Season '+esc(s.number)+'</strong><span class="meta">'+esc([s.year,Number.isInteger(s.count)?s.count+' episodes':''].filter(Boolean).join(' · '))+'</span></div>').join('')+'</div></section>':'';
 const names=p.providers?[...new Set(['flatrate','rent','buy','ads','free'].flatMap(k=>(p.providers[k]||[]).map(x=>x.provider_name)).filter(Boolean))]:[];
 const trailers=p.videos.map(v=>'<p><a target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/watch?v='+encodeURIComponent(v.key)+'">'+esc(v.name||v.type)+'</a></p>').join('')||'<p><a target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query='+encodeURIComponent(t.title+' official trailer')+'">Find official trailers on YouTube</a></p>';
 return (p.detailUnavailable?'<p class="notice">Some catalogue details are unavailable. '+(t.source==='tmdb'&&!movieCredential()?'Configure your TMDB key in Settings.':'Available information is shown below.')+'</p>':'')+
 (bits.length?'<section class="panel preview-facts">'+bits.map(([k,v])=>'<div><span class="meta">'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</section>':'')+
 '<section class="panel"><h3>Overview</h3><p>'+esc(summary||'No synopsis available.')+'</p></section>'+
 '<section class="panel"><h3>Cast</h3>'+(cast?'<div class="up-cast preview-cast-grid">'+cast+'</div>':'<p class="muted">'+(p.castUnavailable?'Cast information could not be loaded.':'No cast information listed.')+'</p>')+'</section>'+seasons+
 '<section class="panel"><h3>Trailers</h3>'+trailers+'<h3>Where to watch in Canada</h3><p>'+esc(names.join(' · ')||'Streaming provider information unavailable.')+'</p>'+(safeUrl(p.providers?.link)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(p.providers.link))+'">Check provider details</a>':'')+'<p class="notice">Catalogue information from TVMaze and/or TMDB. Streaming availability can change.</p></section>';
}
async function openCataloguePreview(id){
 if(endingDeviceSession)return;
 const saved=db.items[id],t=saved&&!saved.trashedAt&&['tv','movie'].includes(saved.type)?saved:currentResults.find(x=>x.id===id);
 if(!t)return notify('This search result is no longer available. Search again.');
 activeId=null;addingTitleId=null;
 modal('Catalogue details','<div class="detailhero">'+poster(t)+'<div class="grow"><h2>'+esc(t.title)+'</h2><p class="meta">'+(t.type==='movie'?'Movie':'TV show')+' · '+esc(t.year||'')+'</p><p class="meta">Preview only · does not add to your library</p>'+(safeUrl(t.sourceUrl)?'<a target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(t.sourceUrl))+'">Catalogue source</a>':'')+'</div></div><div id="cataloguePreviewBody" role="status"><p class="muted">Loading cast and catalogue information…</p></div>');
 $('modal').scrollTop=0;$('modalBody').scrollTop=0;
 const root=$('cataloguePreviewBody');
 try{const p=await fetchCataloguePreview(t,sessionAbort.signal);if(!endingDeviceSession&&$('cataloguePreviewBody')===root)root.innerHTML=cataloguePreviewHTML(t,p)}
 catch(e){if(!endingDeviceSession&&$('cataloguePreviewBody')===root)root.innerHTML='<p class="error">Catalogue information could not be loaded. Close and try again.</p>'}
}
function resultHTML(t,own,i){
  const m=own?t:match(t),s=catalogueStatus(m),progress=m&&m.type==='tv'?info(m):null;
  const trashed=!m&&Object.values(db.items).find(x=>x.trashedAt&&x.type===t.type&&(x.id===t.id||norm(x.title)===norm(t.title)&&(!x.year||!t.year||String(x.year)===String(t.year))));
  const removed=!m&&!!db.deleted[t.id];
  const details='<button type="button" class="ghost catalogue-preview-button" data-id="'+esc(own?m.id:t.id)+'" onclick="openCataloguePreview(this.dataset.id)">View details</button>';
  const actions=m?'<button data-id="'+esc(m.id)+'" onclick="openDetail(this.dataset.id)">Open</button>'+(canBulkWatch(m)?watchedActionHTML(m,i,true):''):trashed?'<span class="meta">Previously deleted</span>':removed?'<span class="meta">Previously removed</span>':'<button class="primary" onclick="addResult('+Number(i)+',this)">Add to watchlist</button>'+watchedActionHTML(t,i,false);
  return '<div class="searchresult catalogue-result '+viewingHighlight(m).cls+'">'+poster(t)+'<div class="grow"><button type="button" class="catalogue-title-link" data-id="'+esc(own?m.id:t.id)+'" onclick="openCataloguePreview(this.dataset.id)">'+esc(t.title)+'</button><div class="meta">'+(t.type==='movie'?'Movie':'TV show')+' '+esc(t.year||'')+'</div>'+(m&&viewingHighlight(m).label?viewingStateLabel(m,info(m)):'<span class="catalogue-status status-'+(trashed||removed?'paused':s.cls)+'">'+esc(trashed?'Previously deleted':removed?'Previously removed':s.label)+'</span>')+(progress?'<div class="meta">'+progress.watched+'/'+progress.total+' episodes watched</div>':'')+'</div><div class="catalogue-result-actions">'+details+actions+'</div></div>';
}
async function addResult(i,b){let t=currentResults[i];if(!t)return;let m=match(t);if(m)return openDetail(m.id);b.disabled=true;b.textContent='Adding…';try{t={...t,seasons:{},addedAt:now(),rating:'',notes:'',status:'watchlist'};if(t.type==='tv')await fetchSeasons(t);if(t.type==='movie'&&t.source==='tmdb'&&movieCredential())try{const d=await tget('/movie/'+t.externalId);t.runtime=d.runtime||0;t.releaseDate=d.release_date||t.releaseDate||'';t.genres=(d.genres||[]).map(x=>x.name)}catch{}const existing=match(t);if(existing){b.disabled=false;b.textContent='Open';return openDetail(existing.id)}if(db.items[t.id]?.trashedAt||db.deleted[t.id]){b.disabled=false;b.textContent='Add to watchlist';notify('This title was previously removed.');return}if(!await saveNewTitle(t)){b.disabled=false;b.textContent='Add to watchlist'}}catch(e){notify('Could not load episodes. Try again or add manually.');b.disabled=false;b.textContent='Add'}}
function applyCatalogue(t,show,list,premieres,trackNew=false){const old=t.seasons||{},map={},priorById=new Map(Object.values(old).flatMap(x=>x.episodes).map(e=>[e.id,e])),newIds=new Set(t.newEpisodeIds||[]),newSeasons=new Set(t.newSeasonNumbers||[]);for(const e of list){if(!Number.isInteger(e.season)||!Number.isInteger(e.number)||e.id==null)continue;const id='maze-ep-'+e.id,prior=priorById.get(id),s=map[e.season]||={number:e.season,episodes:[]};s.episodes.push({id,season:e.season,number:e.number,title:e.name||'Episode '+e.number,runtime:e.runtime||prior?.runtime||0,airdate:e.airdate||'',releaseUnknown:!e.airdate&&!prior?.watched&&(!prior||!!prior.releaseUnknown),watched:prior?.watched||null});if(trackNew&&!prior)newIds.add(id);if(trackNew&&!old[e.season])newSeasons.add(e.season)}for(const s of Object.values(old))for(const e of s.episodes)if(e.watched&&!Object.values(map).some(x=>x.episodes.some(y=>y.id===e.id)))(map[s.number]||={number:s.number,episodes:[]}).episodes.push(e);for(const s of Object.values(map))s.episodes.sort((a,b)=>a.number-b.number);t.seasons=map;if(show?.status)t.catalogStatus=show.status;if(show?.image?.medium)t.poster=show.image.medium;if(Array.isArray(show?.genres))t.genres=show.genres;if(show?.averageRuntime||show?.runtime)t.runtime=show.averageRuntime||show.runtime;if(premieres)t.seasonPremieres=premieres;t.newEpisodeIds=[...newIds].filter(id=>episodes(t).some(e=>e.id===id&&!e.watched));t.newSeasonNumbers=[...newSeasons].filter(n=>map[n]?.episodes.some(e=>!e.watched));return t}
async function fetchSeasons(t){if(t.source!=='maze')return;const list=await getJSON('https://api.tvmaze.com/shows/'+t.externalId+'/episodes');if(!Array.isArray(list))throw Error('Invalid episode catalogue');applyCatalogue(t,null,list,null,false)}
const CATALOGUE_CHECKS='watch-history-catalogue-checks-v1',CATALOGUE_INTERVAL=60*60*1000;
let catalogueChecks={},catalogueBusy=false,catalogueTimer=null;const refreshingTitles=new Set();try{catalogueChecks=JSON.parse(deviceStorage.getItem(CATALOGUE_CHECKS)||'{}')||{}}catch(e){}
function rememberCatalogue(id,delay=CATALOGUE_INTERVAL){catalogueChecks[id]=Date.now()+delay;try{deviceStorage.setItem(CATALOGUE_CHECKS,JSON.stringify(catalogueChecks))}catch(e){}}
function queueCatalogue(delay=1200){if(window.watchAccess?.kind==='full')return;if(movieImportBusy||englishImportBusy||!storageReady||!hasServerSnapshot||endingDeviceSession||catalogueTimer!==null||catalogueBusy||navigator.onLine===false||document.visibilityState==='hidden')return;catalogueTimer=setTimeout(()=>{catalogueTimer=null;refreshCatalogue()},delay)}
async function updateCatalogue(id,force=false){if(refreshingTitles.has(id)||navigator.onLine===false)return false;const original=db.items[id];if(!original||disposableImportedTitle(original)||original.source!=='maze'||!original.externalId||(!force&&catalogueChecks[id]>Date.now()))return false;refreshingTitles.add(id);try{const base='https://api.tvmaze.com/shows/'+encodeURIComponent(original.externalId),show=await getJSON(base+'?embed=episodes'),list=show?._embedded?.episodes;if(!Array.isArray(list))throw Error('Episode list unavailable');let premieres=null;try{let seasons=await getJSON(base+'/seasons');if(Array.isArray(seasons))premieres=Object.fromEntries(seasons.filter(s=>Number.isInteger(s.number)&&s.premiereDate).map(s=>[s.number,s.premiereDate]))}catch(e){/* episode dates remain available if season endpoint fails */}const latest=db.items[id];if(!latest||latest.externalId!==original.externalId)return false;if(!list.length&&episodes(latest).length)throw Error('Empty catalogue, keeping existing episodes');const next=copyTitle(id);applyCatalogue(next,show,list,premieres,true);if(JSON.stringify(next)!==JSON.stringify(latest)){if(!await recordUpdate(next,true))throw Error('Unable to save catalogue');if(view==='library'&&$('cards')&&!$('modal').open&&document.activeElement?.id!=='librarySearch'&&!query.trim())renderLibrary()}rememberCatalogue(id);return true}catch(e){rememberCatalogue(id,/429/.test(e.message)?60000:5*60000);return false}finally{refreshingTitles.delete(id)}}
async function refreshCatalogue(){if(movieImportBusy||englishImportBusy||catalogueBusy||repairBusy||navigator.onLine===false||document.visibilityState==='hidden')return;catalogueBusy=true;try{const ids=all().filter(t=>t.source==='maze'&&!disposableImportedTitle(t)&&(!catalogueChecks[t.id]||catalogueChecks[t.id]<=Date.now())).map(t=>t.id);for(const id of ids){if(movieImportBusy||englishImportBusy||repairBusy||navigator.onLine===false||document.visibilityState==='hidden')break;await updateCatalogue(id);await new Promise(resolve=>setTimeout(resolve,1200))}}finally{catalogueBusy=false}}

function modal(title,html){clearActionStatus();const notice=$('modalNotice');if(notice){notice.textContent='';notice.classList.add('hidden')} $('modalTitle').textContent=title;$('modalBody').innerHTML=html;if(!$('modal').open)$('modal').showModal()}
function old_closeModal(){addingTitleId=null;activeId=null;const dialog=$('modal');if(dialog.open)dialog.close();$('modalBody').innerHTML='';const notice=$('modalNotice');if(notice){notice.textContent='';notice.classList.add('hidden')}};$('modal').addEventListener('close',()=>{if(!$('modal').open){activeId=null;addingTitleId=null}});
let backdropStart=false;
function outsideDialog(e){const d=$('modal'),r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)}
$('modal').addEventListener('pointerdown',e=>{backdropStart=outsideDialog(e)});
$('modal').addEventListener('pointercancel',()=>{backdropStart=false});
$('modal').addEventListener('click',e=>{if(backdropStart&&outsideDialog(e))closeModal();backdropStart=false});
function manual(){activeId=null;modal('Add a title',`<form id="manualForm"><div class="field"><label for="mtitle">Title</label><input id="mtitle" value="${esc(query)}" required></div><div class="formgrid"><div class="field"><label for="mtype">Type</label><select id="mtype" onchange="$('manualSeason').classList.toggle('hidden',this.value==='movie')"><option value="tv">TV show</option><option value="movie">Movie</option></select></div><div class="field"><label for="myear">Release year (optional)</label><input id="myear" type="number" min="1880" max="2200"></div></div><div id="manualSeason" class="field"><label for="mcounts">Episode count per season (optional)</label><input id="mcounts" placeholder="e.g. 10, 8, 12"><small>Season 1: 10 episodes, Season 2: 8, Season 3: 12. Add or edit seasons later.</small></div><button class="primary" type="submit">Save title</button></form>`);$('manualForm').onsubmit=e=>{e.preventDefault();let t={id:'manual-'+uid(),source:'manual',title:$('mtitle').value.trim(),type:$('mtype').value,year:$('myear').value,seasons:{},addedAt:now(),aliases:[],notes:'',rating:'',status:'watchlist'};if(!t.title)return;let existing=match(t);if(existing){openDetail(existing.id);notify('Already in your library');return}if(t.type==='tv'&&$('mcounts').value.trim()){let nums=$('mcounts').value.split(',').map(x=>Number(x.trim()));if(nums.some(x=>!Number.isInteger(x)||x<1||x>500)||nums.length>100){notify('Enter valid episode counts (1–500 per season)');return}nums.forEach((n,i)=>makeSeason(t,i+1,n))}saveNewTitle(t)}}
function makeSeason(t,n,count){let prev=t.seasons[n]?.episodes||[];t.seasons[n]={number:n,episodes:Array.from({length:count},(_,i)=>prev[i]||{id:'manual-'+uid(),season:n,number:i+1,title:'Episode '+(i+1),airdate:'',watched:null})};return true}
let addingTitleId=null;
async function saveNewTitle(t){const previousView=view,previousQuery=query,previousFilter=filter;view='library';query='';filter='all';filtersExpanded=false;if(!await save(t,{close:false,message:'Title'})){view=previousView;query=previousQuery;filter=previousFilter;return false}addingTitleId=t.id;openDetail(t.id);notify('Title saved. You can now log your viewing progress.');return true}
function openDetail(id){if(addingTitleId&&addingTitleId!==id)addingTitleId=null;activeId=id;renderDetail(id)}
async function saveViewingEdit(t,message){const adding=addingTitleId===t.id;if(!await save(t,{close:!adding,message}))return false;if(adding){openDetail(t.id);notify(message+' saved online')}return true}
function old_renderDetail(id,preserve=false){let t=db.items[id];if(!t)return closeModal();let i=info(t),opened=preserve?[...$('modalBody').querySelectorAll('details[open]')].map(x=>x.dataset.season):[],scroll=preserve?$('modal').scrollTop:0,bodyScroll=preserve?$('modalBody').scrollTop:0,draft=preserve?Object.fromEntries(['drating','dstatus','dnotes','dalias'].filter(k=>$(k)).map(k=>[k,$(k).value])):{};let seasons=Object.values(t.seasons||{}).sort((a,b)=>a.number-b.number);modal(addingTitleId===id?'Log viewing progress':'Viewing details',`<div class="detailhero ${viewingHighlight(t,i).cls}">${poster(t)}<div class="grow"><h2>${esc(t.title)}</h2><div class="meta">${t.type==='tv'?'TV show':'Movie'} ${esc(t.year||'')} ${t.catalogStatus?' · '+esc(t.catalogStatus):''}</div>${viewingStateLabel(t,i)}${t.type==='tv'?releaseHTML(i):''}<div class="meta">${i.last?'Last watched: '+esc(dateText(i.last)):i.started?'Watched · date unknown':'Not watched yet'}</div>${t.type==='tv'?`<div class="meta">${i.complete} of ${i.seasons} seasons complete · ${i.watched} of ${i.total} episodes</div><div class="bar"><i style="width:${i.total?i.watched/i.total*100:0}%"></i></div>`:''}</div></div>${addingTitleId===id?`<div class="panel add-progress-hint"><strong>Title added to your library</strong><p>${t.type==='tv'?'Use Watched all episodes to log every released episode at once, or expand a season for individual progress.':'Mark the movie watched if you have already seen it.'} Progress saves automatically. Close this window when finished, or save personal details below.</p></div>`:''}${i.next&&i.started?`<div class="panel"><strong>Continue watching</strong><p>Season ${i.next.season}, Episode ${i.next.number} · ${esc(i.next.title)}</p><button class="primary" onclick="toggleEpisode('${esc(id)}','${esc(i.next.id)}',true)">Mark episode watched</button></div>`:''}${t.type==='movie'?`<div class="section"><button class="primary" onclick="toggleMovie('${esc(id)}')">${t.movieWatched?'Mark unwatched':'Mark watched now'}</button> <button onclick="editDate('${esc(id)}','movie')">${t.movieWatched?'Edit viewing date':'Log past viewing'}</button></div>`:`<div class="section split"><h3>Seasons & episodes</h3>${t.source==='maze'?`<button class="ghost" onclick="refreshTitle('${esc(id)}',this)">Refresh</button>`:`<button class="ghost" onclick="seasonEditor('${esc(id)}')">+ Season / edit</button>`}</div>${seasons.length?seasons.map(s=>seasonHTML(t,s,opened)).join(''):'<p class="notice">No episodes yet. Add a season to start tracking.</p>'}${i.upcoming?`<p class="notice">${i.upcoming} upcoming episode(s) listed in the catalogue.</p>`:''}`}<div class="section"><h3>Personal details</h3><div class="formgrid"><div class="field"><label for="drating">Rating / 10</label><input id="drating" type="number" min="0" max="10" step="0.5" value="${esc(t.rating??'')}"></div><div class="field"><label for="dstatus">Library status</label><select id="dstatus"><option value="watchlist" ${!['paused','dropped'].includes(t.status)?'selected':''}>Automatic</option><option value="paused" ${t.status==='paused'?'selected':''}>On hold</option><option value="dropped" ${t.status==='dropped'?'selected':''}>Dropped</option></select></div><div class="field full"><label for="dnotes">Notes</label><textarea id="dnotes" rows="3" placeholder="What did you think?">${esc(t.notes||'')}</textarea></div><div class="field full"><label for="dalias">Alternate titles (comma-separated)</label><input id="dalias" value="${esc((t.aliases||[]).join(', '))}"></div></div><div class="row"><button class="primary" onclick="saveDetails('${esc(id)}')" >${addingTitleId===id?'Save details & finish':'Save details'}</button><button class="danger ghost" onclick="removeItem('${esc(id)}')">Remove title</button>${safeUrl(t.sourceUrl)?`<a class="tiny" href="${esc(safeUrl(t.sourceUrl))}" target="_blank" rel="noopener">Catalogue source</a>`:''}</div></div>`);$('modal').scrollTop=scroll;$('modalBody').scrollTop=bodyScroll;for(const [k,v] of Object.entries(draft))if($(k))$(k).value=v}
function seasonHTML(t,s,opened){let w=s.episodes.filter(e=>e.watched).length,tot=s.episodes.length,a=s.episodes.filter(available).length;return `<details class="season" data-season="${s.number}" ${opened.includes(String(s.number))?'open':''}><summary><div class="grow"><strong>Season ${s.number}</strong><div class="meta">${w} of ${tot} episodes watched${a<tot?' · '+(tot-a)+' upcoming':''}</div></div><span class="tag ${w===tot&&tot?'':'neutral'}">${w===tot&&tot?'Watched':w?'In progress':'Not watched'}</span></summary><div class="seasonbody"><div class="row"><button class="primary" onclick="markSeason('${esc(t.id)}',${s.number},true)">Mark released episodes watched</button><button class="ghost" onclick="seasonDate('${esc(t.id)}',${s.number})">Past date</button>${w?`<button class="ghost" onclick="markSeason('${esc(t.id)}',${s.number},false)">Clear season</button>`:''}</div>${s.episodes.sort((a,b)=>a.number-b.number).map(e=>`<div class="episode"><input type="checkbox" aria-label="Mark season ${e.season} episode ${e.number} watched" ${e.watched?'checked':''} ${!available(e)&&!e.watched?'disabled':''} onchange="toggleEpisode('${esc(t.id)}','${esc(e.id)}',this.checked)"><div class="grow"><strong>E${String(e.number).padStart(2,'0')} · ${esc(e.title)}</strong><div class="meta">${e.watched?esc(dateText(e.watched.at)):!available(e)?'Upcoming · '+(e.airdate?esc(e.airdate):'Date not announced'):e.airdate?'Aired '+esc(e.airdate):'Not watched'}</div></div>${available(e)||e.watched?`<button class="ghost" onclick="editDate('${esc(t.id)}','${esc(e.id)}')">${e.watched?'Edit date':'Date'}</button>`:''}</div>`).join('')}</div></details>`}
function toggleEpisode(id,eid,on){let t=copyTitle(id),e=episodes(t).find(e=>e.id===eid);if(!e)return;e.watched=on?{at:now()}:null;save(t,{close:false,message:'Episode progress'})}
function toggleMovie(id){let t=copyTitle(id);t.movieWatched=t.movieWatched?null:{at:now()};save(t,{close:false,message:'Movie progress'})}
function markSeason(id,n,on){let t=copyTitle(id),s=t.seasons[n];let stamp=now();s.episodes.forEach(e=>{if(on){if(available(e)&&!e.watched)e.watched={at:stamp}}else e.watched=null});save(t,{close:false,message:'Season progress'})}
function dateForm(id,eid,season){let t=db.items[id],e=eid==='movie'?t:episodes(t).find(e=>e.id===eid),prev=eid==='movie'?t.movieWatched:e?.watched;activeId=null;modal(season?'Log past season':'Viewing date',`<form id="dateForm"><p class="muted">${season?'Apply one viewing date to unmarked, released episodes in this season. Existing dates are preserved.':'Choose the actual viewing date and time, or mark the date as unknown.'}</p><div class="field"><label for="watchedDate">Date and time (your device time zone)</label><input type="datetime-local" id="watchedDate" value="${localDT(prev?.at||new Date())}" max="${localDT()}"></div><div class="row"><button type="submit" class="primary">Save date</button><button type="button" onclick="applyDate('${esc(id)}','${esc(eid||'')}',${season||0},null)">Date unknown</button><button type="button" class="ghost" onclick="openDetail('${esc(id)}')">Back</button></div></form>`);$('dateForm').onsubmit=ev=>{ev.preventDefault();let d=$('watchedDate').value;if(!d||new Date(d)>new Date()){notify('Choose a valid past date');return}applyDate(id,eid,season,new Date(d).toISOString())}}
function editDate(id,eid){dateForm(id,eid,0)}function seasonDate(id,n){dateForm(id,'',n)}function applyDate(id,eid,season,at){let t=copyTitle(id);if(season)t.seasons[season].episodes.forEach(e=>{if(available(e)&&!e.watched)e.watched={at}});else if(eid==='movie')t.movieWatched={at};else{let e=episodes(t).find(e=>e.id===eid);if(e)e.watched={at}}saveViewingEdit(t,'Viewing record')}
function seasonEditor(id){let t=copyTitle(id);activeId=null;modal('Add or edit a season',`<form id="seasonForm"><div class="field"><label for="snum">Season number</label><input id="snum" type="number" min="1" max="999" required value="${Math.max(0,...Object.keys(t.seasons).map(Number))+1}" onchange="$('scount').value=db.items['${esc(id)}'].seasons[this.value]?.episodes.length||''"></div><div class="field"><label for="scount">Total episodes in this season</label><input id="scount" type="number" min="1" max="500" required></div><div class="row"><button class="primary">Save season</button><button type="button" class="ghost" onclick="openDetail('${esc(id)}')">Back</button></div></form>`);$('seasonForm').onsubmit=e=>{e.preventDefault();if(makeSeason(t,Number($('snum').value),Number($('scount').value))){saveViewingEdit(t,'Season')}}}
function saveDetails(id){let t=copyTitle(id),r=$('drating').value;if(r!==''&&(!Number.isFinite(+r)||+r<0||+r>10)){notify('Rating must be between 0 and 10');return}t.rating=r===''?'':+r;t.status=$('dstatus').value;t.notes=$('dnotes').value;t.aliases=$('dalias').value.split(',').map(x=>x.trim()).filter(Boolean);save(t,{close:true,message:'Details'})}
async function refreshTitle(id,b){b.disabled=true;const ok=await updateCatalogue(id,true);if(ok){closeModal();view='library';query='';render();notify('Episode catalogue refreshed')}else{b.disabled=false;notify('Refresh unavailable. Existing viewing records are safe.')}}
function renderHistory(){let h=all().flatMap(t=>t.type==='movie'?(t.movieWatched?[{t,e:null,at:t.movieWatched.at}]:[]):episodes(t).filter(e=>e.watched).map(e=>({t,e,at:e.watched.at})));h.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));$('main').innerHTML=renderPageHeader('Viewing activity','History','Your watched episodes and movies, most recent first.')+(h.length?`<div class="panel">${h.map(({t,e,at})=>`<div class="historyline"><div><strong>${esc(t.title)}</strong><div class="meta">${e?`S${e.season} E${e.number} · ${esc(e.title)}`:'Movie'} · ${esc(dateText(at))}</div></div><button class="ghost" onclick="openDetail('${esc(t.id)}')">Open</button></div>`).join('')}</div>`:'<div class="empty"><h3>No viewing records yet</h3><p>Mark an episode or movie watched to see it here.</p></div>')}
let noteQuery='',noteCategoryFilter='all',noteSort='recent';
function installNoteStyles(){
  if($('notepadCategoryStyles'))return;
  const style=document.createElement('style');
  style.id='notepadCategoryStyles';
  style.textContent=`
  .np-workspace{display:grid;grid-template-columns:minmax(190px,235px) minmax(0,1fr);gap:20px;align-items:start;margin-top:12px}
  .np-sidebar{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:12px;min-width:0}
  .np-sidebar-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 3px 10px}
  .np-sidebar-head strong{font-size:13px;letter-spacing:.2px}
  .np-sidebar-head button{font-size:12px;padding:6px 9px}
  .np-categories{display:grid;gap:5px;max-height:65dvh;overflow:auto}
  .np-cat{display:flex;align-items:center;gap:9px;min-height:42px;width:100%;text-align:left;border-color:transparent;background:transparent;padding:8px 10px;font-size:13px;color:var(--muted)}
  .np-cat.active{background:#27382f;color:var(--accent);border-color:#3d594b}
  .np-cat-name{flex:1;overflow-wrap:anywhere;min-width:0}
  .np-count{font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;flex:none}
  .np-main{min-width:0}
  .np-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 4px}
  .np-head h2{overflow-wrap:anywhere;font-size:21px}
  .np-head .meta{font-weight:400;margin-top:3px}
  .np-main .toolbar{margin:12px 0}
  .np-main .note-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:11px;margin-top:12px}
  .np-main .note-card{min-height:158px;padding:15px;gap:9px}
  .np-card-category{display:inline-block;align-self:flex-start;max-width:100%;overflow-wrap:anywhere;color:var(--accent);font-size:11px;font-weight:650;background:#27382f;border-radius:6px;padding:3px 8px}
  .np-card-category.uncategorized{color:var(--muted);background:var(--panel2)}
  .np-main .empty{margin-top:12px;padding:32px 16px}

  /* Compact file explorer: collapsed imports do not render their individual notes. */
  .np-file-list{display:grid;gap:8px;margin-top:12px;min-width:0}
  .np-file-group,.np-single-file{background:var(--panel);border:1px solid var(--line);border-radius:10px;min-width:0;overflow:hidden}
  .np-group-toggle{display:flex;width:100%;align-items:center;gap:10px;text-align:left;min-height:62px;padding:11px 13px;background:transparent;border:0;border-radius:0;color:var(--text)}
  .np-group-head{display:flex;align-items:center}
  .np-group-head .np-group-toggle{flex:1;min-width:0}
  .np-group-head .np-copy-all{flex:none;white-space:nowrap;margin-right:10px;padding:9px 12px;font-size:13px}
  .np-group-toggle:hover,.np-file-open:hover{background:var(--panel2)}
  .np-group-toggle:focus-visible,.np-file-open:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
  .np-chevron{width:14px;height:14px;flex:none;color:var(--muted);transition:transform .12s}
  .np-group-toggle[aria-expanded=true] .np-chevron{transform:rotate(90deg)}
  .np-folder-icon{width:24px;height:24px;flex:none;color:#d5ab60}
  .np-file-icon{width:18px;height:18px;flex:none;color:var(--muted)}
  .np-file-text{flex:1;min-width:0;display:grid;gap:3px}
  .np-file-name{font-size:14px;font-weight:650;overflow-wrap:anywhere;line-height:1.4}
  .np-file-meta{font-size:11px;color:var(--muted);line-height:1.45;overflow-wrap:anywhere}
  .np-group-toggle .np-file-name{font-size:15px}
  .np-group-body{border-top:1px solid var(--line);padding:4px 10px 10px 16px}
  .np-file-row{display:flex;align-items:center;gap:6px;min-width:0}
  .np-group-body .np-file-row+.np-file-row{border-top:1px solid var(--line)}
  .np-file-open{flex:1;display:flex;align-items:center;gap:9px;min-width:0;padding:9px 8px;min-height:50px;text-align:left;background:transparent;border:0;border-radius:6px;color:var(--text)}
  .np-file-actions{display:flex;align-items:center;gap:5px;flex:none;padding-right:5px}
  .np-file-actions button,.np-group-actions button,.np-group-more{font-size:12px;padding:7px 10px;white-space:nowrap}
  .np-file-actions .danger,.np-group-actions .danger{color:var(--text);border-color:var(--line)}
  .np-file-actions .danger:hover,.np-group-actions .danger:hover{color:#e36b72;border-color:#e36b72}
  .np-group-footer{border-top:1px solid var(--line);padding:10px 4px 0;margin-top:4px;display:grid;gap:7px}
  .np-group-actions{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .np-group-more{margin:8px 4px 2px}
  .np-group-warning{font-size:12px;color:var(--muted);overflow-wrap:anywhere}
  .np-single-file{padding:0 7px}
  @media(max-width:520px){.np-group-toggle{padding:10px;gap:7px}.np-group-body{padding:3px 5px 8px}.np-file-open{gap:6px;padding:8px 4px}.np-file-actions button,.np-group-actions button{padding:7px 8px;font-size:11px}.np-file-actions{gap:4px;padding-right:1px}.np-file-name{font-size:13px}.np-group-toggle .np-file-name{font-size:14px}.np-single-file{padding:0 4px}}

  .np-manage-list{display:grid;gap:8px;margin-top:14px}
  .np-manage-row{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:10px;flex-wrap:wrap}
  .np-manage-row .grow{min-width:80px;overflow-wrap:anywhere}
  .np-manage-row button{font-size:12px;padding:7px 9px}
  .np-note-form .note-editor{min-height:300px}
  .np-plain-note .note-editor{font-family:Consolas,ui-monospace,SFMono-Regular,monospace;line-height:1.5;font-size:14px;tab-size:4;resize:vertical;min-height:55dvh}
  /* Keep individual notes in a centered, compact editor; bulk imports are unchanged. */
  #modal.up-full-note:has(.np-plain-note){width:min(1100px,86vw);height:auto;max-height:84dvh;margin:auto}
  #modal.up-full-note:has(.np-plain-note) #noteText{height:43dvh;min-height:180px}
  @media(max-width:720px){#modal.up-full-note:has(.np-plain-note){width:94vw;max-height:86dvh}#modal.up-full-note:has(.np-plain-note) #noteText{height:38dvh;min-height:140px}}
  .np-plain-status{gap:8px;flex-wrap:wrap;margin-top:6px}
  .np-plain-status #noteCount{font-variant-numeric:tabular-nums;white-space:nowrap;margin-left:auto}
  .np-note-organization summary{cursor:pointer;margin:8px 0}
  .np-note-organization .row{gap:6px}
  .np-header-actions{flex-wrap:nowrap;gap:6px}
  .np-category-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .np-bulk-form .note-editor{font-family:Consolas,ui-monospace,SFMono-Regular,monospace;font-size:14px;line-height:1.5;min-height:35dvh;tab-size:4}
  .np-batch-summary{display:grid;gap:12px}
  .np-batch-summary h3{overflow-wrap:anywhere}
  .np-batch-summary .row{flex-wrap:wrap}
  .np-batch-summary p{margin:0}
  @media(max-width:520px){.np-header-actions button{font-size:12px;padding:7px 8px}.np-bulk-form .note-editor{min-height:28dvh}}
  .np-editor-actions{position:sticky;bottom:0;z-index:1;background:var(--panel);border-top:1px solid var(--line);padding:12px 0 2px}
  @media(max-width:720px){
    .np-workspace{display:block;margin-top:7px}
    .np-sidebar{padding:9px;margin-bottom:16px}
    .np-sidebar-head{padding:0 2px 7px}
    .np-categories{display:flex;overflow-x:auto;max-height:none;gap:6px;padding-bottom:3px}
    .np-cat{width:auto;flex:0 0 auto;max-width:215px;min-height:40px;padding:7px 10px;border-color:var(--line)}
    .np-cat-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .np-main .note-grid{grid-template-columns:1fr;gap:9px}
    .np-main .note-card{min-height:130px}
    .np-main .toolbar select{max-width:100%;width:100%}
    .np-note-form .note-editor{min-height:220px}
    .np-editor-actions button{padding:9px 11px}
  }`;
  document.head.appendChild(style);
}
function allNoteCategories(){
  return Object.values(db.items).filter(t=>t?.type==='note-category'&&typeof t.title==='string'&&/^note-category-[a-zA-Z0-9_-]+$/.test(t.id)).sort((a,b)=>a.title.localeCompare(b.title,undefined,{sensitivity:'base'})||a.id.localeCompare(b.id));
}
function validNoteCategory(id){
  return typeof id==='string'&&/^note-category-[a-zA-Z0-9_-]+$/.test(id)&&db.items[id]?.type==='note-category';
}
function noteCategoryId(t){return validNoteCategory(t?.categoryId)?t.categoryId:''}
function old_noteCategoryName(t){const id=noteCategoryId(t);return id?db.items[id].title:'Uncategorized'}
function selectNoteCategory(id){
  noteCategoryFilter=id==='all'||id===''||validNoteCategory(id)?id:'all';
  renderNoteList();
}
function renderNotepad(){
  installNoteStyles();
  $('main').innerHTML=renderPageHeader('Your space','Notepad','',`<div class="row np-header-actions"><button class="ghost" onclick="openBulkNoteImport()">Bulk import</button><button class="primary" onclick="editNote()">+ New note</button></div>`)+`<div id="notepadSync">${syncPanel()}</div><div class="np-workspace"><aside class="np-sidebar" aria-label="Note categories"><div class="np-sidebar-head"><strong>Categories</strong><button type="button" onclick="manageNoteCategories()">Manage</button></div><div id="noteCategories" class="np-categories"></div></aside><section class="np-main" aria-label="Notes"><div id="noteHeading" class="np-head"></div><div class="toolbar"><input id="noteSearch" type="search" placeholder="Search titles or filenames…" aria-label="Search note titles or filenames" value="${esc(noteQuery)}" oninput="noteQuery=this.value;renderNoteList()"><select aria-label="Sort notes" onchange="noteSort=this.value;renderNoteList()"><option value="recent" ${noteSort==='recent'?'selected':''}>Recently edited</option><option value="title" ${noteSort==='title'?'selected':''}>Title A–Z</option><option value="created" ${noteSort==='created'?'selected':''}>Recently created</option></select></div><div id="noteList"></div><p class="notice">Notes and categories are public until owner-only rules are published. Do not enter passwords or sensitive information.</p></section></div>`;
  renderNoteList();
}
function old_renderNoteList(){
  const root=$('noteList');if(!root)return;
  const notes=allNotes(),cats=allNoteCategories(),counts=new Map();
  for(const t of notes){const id=noteCategoryId(t);counts.set(id,(counts.get(id)||0)+1)}
  if(noteCategoryFilter!=='all'&&noteCategoryFilter!==''&&!validNoteCategory(noteCategoryFilter))noteCategoryFilter='all';
  const filters=[{id:'all',title:'All notes',count:notes.length},...cats.map(c=>({id:c.id,title:c.title,count:counts.get(c.id)||0})),{id:'',title:'Uncategorized',count:counts.get('')||0}];
  $('noteCategories').innerHTML=filters.map(c=>`<button type="button" class="np-cat ${noteCategoryFilter===c.id?'active':''}" aria-pressed="${noteCategoryFilter===c.id}" data-category="${esc(c.id)}" onclick="selectNoteCategory(this.dataset.category)"><span aria-hidden="true">${c.id==='all'?'≡':c.id===''?'–':'▱'}</span><span class="np-cat-name">${esc(c.title)}</span><span class="np-count">${c.count}</span></button>`).join('');
  const current=filters.find(c=>c.id===noteCategoryFilter);
  const q=noteQuery.toLowerCase().trim();
  const visible=notes.filter(t=>(noteCategoryFilter==='all'||noteCategoryId(t)===noteCategoryFilter)&&(!q||[t.title,noteCategoryName(t)].some(v=>String(v||'').toLowerCase().includes(q)))).sort((a,b)=>noteSort==='title'?String(a.title||'').localeCompare(String(b.title||''),undefined,{sensitivity:'base'}):String(b[noteSort==='created'?'addedAt':'updatedAt']||'').localeCompare(String(a[noteSort==='created'?'addedAt':'updatedAt']||'')));
  $('noteHeading').innerHTML=`<div><h2>${esc(current.title)}</h2><div class="meta">${visible.length}${q?' of '+current.count:''} ${visible.length===1?'note':'notes'}</div></div>${q?'<button class="ghost" type="button" onclick="noteQuery=\'\';$(\'noteSearch\').value=\'\';renderNoteList()">Clear search</button>':''}`;
  root.innerHTML=visible.length?`<div class="note-grid">${visible.map(t=>`<button class="note-card" type="button" data-note="${esc(t.id)}" onclick="editNote(this.dataset.note)"><span class="np-card-category ${noteCategoryId(t)?'':'uncategorized'}">${esc(noteCategoryName(t))}</span><strong>${esc(t.title||'Untitled note')}</strong><div class="note-preview">${'Contents load on open'}</div><div class="meta">Edited ${esc(dateText(t.updatedAt))}</div></button>`).join('')}</div>`:`<div class="empty"><h3>${q?'No matching notes':'No notes here yet'}</h3><p>${q?'Try another search or choose All notes.':'Create a note in this category.'}</p>${q?'':'<button class="primary" type="button" onclick="editNote()">Create a note</button>'}</div>`;
}
function old_manageNoteCategories(){
  activeId=null;
  const cats=allNoteCategories();
  modal('Manage categories',`<form id="categoryForm"><div class="field"><label for="categoryName">New category</label><input id="categoryName" maxlength="80" placeholder="e.g. Personal, Ideas, To-do" required></div><button class="primary" type="submit">Add category</button></form><div class="np-manage-list">${cats.length?cats.map(c=>`<div class="np-manage-row"><div class="grow"><strong>${esc(c.title)}</strong><div class="meta">${allNotes().filter(t=>noteCategoryId(t)===c.id).length} notes</div></div><button type="button" data-category="${esc(c.id)}" onclick="renameNoteCategory(this.dataset.category)">Rename</button><button type="button" class="danger ghost" data-category="${esc(c.id)}" onclick="deleteNoteCategory(this.dataset.category)">Delete</button></div>`).join(''):'<p class="muted">No custom categories yet.</p>'}</div><p class="notice">Deleting a category moves its notes to Uncategorized. No note text is deleted.</p>`);
  $('categoryForm').onsubmit=e=>{e.preventDefault();saveNoteCategory(null,$('categoryName').value)};
}
function old_renameNoteCategory(id){
  if(!validNoteCategory(id)){manageNoteCategories();return}
  const base=db.items[id].updatedAt;
  modal('Rename category',`<form id="categoryForm"><div class="field"><label for="categoryName">Category name</label><input id="categoryName" maxlength="80" value="${esc(db.items[id].title)}" required></div><div class="row"><button class="primary" type="submit">Save name</button><button type="button" class="ghost" onclick="manageNoteCategories()">Cancel</button></div></form>`);
  $('categoryForm').onsubmit=e=>{e.preventDefault();if(db.items[id]?.updatedAt!==base){notify('Category changed on another device. Reopen it to try again.');return}saveNoteCategory(id,$('categoryName').value)};
}

async function deleteNoteCategory(id){
  if(!validNoteCategory(id))return false;
  if(!await deleteLocalRecord(id,db.items[id]))return false;
  if(noteCategoryFilter===id)noteCategoryFilter='';
  renderNoteList();manageNoteCategories();notify('Category deleted. Notes kept.');return true;
}
function saveConfig(){deviceStorage.setItem(CONFIG,JSON.stringify(config));return true}
function validRecord(t,id){if(id===MOVIE100_ID)return movieImportRecord(t,id);if(id===ENGLISH100_ID)return englishImportRecord(t,id);if(id===CATALOGUE_REPAIR_ID)return repairRecordValid(t,id);if(id===EXTRA_IMPORT_ID)return t?.id===id&&t.type==='watchlist-import'&&t.title==='Recent 100-title watchlist import'&&t.batch==='recent100-v37'&&typeof t.updatedAt==='string';if(t?.type==='collection')return t.id===id&&/^collection-[a-zA-Z0-9_-]+$/.test(id)&&typeof t.title==='string'&&t.title.length>0&&t.title.length<=80&&typeof t.updatedAt==='string';if(id===TMDB_SHARED_ID)return t?.id===id&&t.type==='catalogue-config'&&t.title==='Shared movie catalogue settings'&&typeof t.credential==='string'&&t.credential.length>0&&t.credential.length<=2048&&/^(?:[a-fA-F0-9]{32}|[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(t.credential)&&typeof t.updatedAt==='string';if(t?.type==='note-category')return t.id===id&&/^note-category-[a-zA-Z0-9_-]+$/.test(id)&&typeof t.title==='string'&&t.title.trim().length>0&&t.title.length<=80&&typeof t.updatedAt==='string';if(t?.type==='note')return t.id===id&&/^note-[a-zA-Z0-9_-]+$/.test(id)&&typeof t.title==='string'&&t.title.length<=200&&typeof t.text==='string'&&t.text.length<=100000&&typeof t.updatedAt==='string';return t&&t.id===id&&/^[a-zA-Z0-9_-]+$/.test(id)&&typeof t.title==='string'&&['tv','movie'].includes(t.type)&&t.seasons&&typeof t.seasons==='object'&&Object.values(t.seasons).every(s=>Number.isInteger(s.number)&&Array.isArray(s.episodes)&&s.episodes.every(e=>typeof e.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(e.id)&&Number.isInteger(e.number)&&Number.isInteger(e.season)))}
const SHARED_COLLECTION='publicWatchHistory';
let syncRequested=true,syncTimer=null,retryDelay=2000,cloudStarting=false;
function recordTime(x){return WatchCloud.stamp(x)}
function scheduleSync(delay=250){
 if(endingDeviceSession||!storageReady)return;syncRequested=true;
 if(syncTimer!==null)clearTimeout(syncTimer);
 if(navigator.onLine===false){syncTimer=null;return}
 syncTimer=setTimeout(()=>{syncTimer=null;syncNow()},delay);
}
function retrySync(){scheduleSync(retryDelay);retryDelay=Math.min(retryDelay*2,60000)}
function old_repaintRemote(){if(view==='library'||view==='history'||view==='statistics')render();else if(view==='notepad')renderNoteList();else updateSyncDisplay();if(activeId&&!db.items[activeId])closeModal()}
async function syncNow(){
 if(endingDeviceSession||!storageReady||navigator.onLine===false||syncBusy)return;
 if(!cloud){await initCloud();return}
 syncBusy=true;syncRequested=false;
 try{
  await queueStorageTask(async()=>{
   const rows=await cloud.rest.list();
   if(endingDeviceSession)return;
   serverGeneration++;const changed=installCloudRows(rows);
   hasServerSnapshot=true;syncVerified=true;syncError='';syncLast=now();retryDelay=2000;
   confirmSaveReceipt();if(changed)repaintRemote();else updateSyncDisplay();updateEnglishImportPanel();updateMovieImportPanel();
  });
  if(window.watchAccess?.kind!=='full'&&hasServerSnapshot&&!legacyCheckStarted){legacyCheckStarted=true;checkLegacyCopies().catch(e=>{legacyStatus='Old browser storage could not be checked: '+String(e.message||e);updateLegacyStatus()})}
  queueCatalogue();
 }catch(e){
  if(endingDeviceSession)return;
  syncError=e.message||String(e);syncVerified=false;hasServerSnapshot=false;
  if(e.code==='permission-denied'){if(window.watchAccess?.kind==='full')return window.watchAccess.end();if(unsub){unsub();unsub=null}installCloudRows(new Map());repaintRemote()}
  else retrySync();
 }finally{syncBusy=false;if(!endingDeviceSession){updateSyncDisplay();if(syncRequested)scheduleSync(0)}}
}
async function initCloud(){
 if(!storageReady||cloudStarting||cloud||navigator.onLine===false||endingDeviceSession)return;
 cloudStarting=true;try{
  const base='https://www.gstatic.com/firebasejs/12.0.0/';
  const [app,authmod]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js')]);
  const instance=app.getApps().find(a=>a.name==='watch-history-public')||app.initializeApp(config.firebase,'watch-history-public');
  if(endingDeviceSession)return;
  const auth=window.watchAccess?.auth||authmod.initializeAuth(instance,{persistence:authmod.inMemoryPersistence,popupRedirectResolver:authmod.browserPopupRedirectResolver});
  cloud={auth,authmod,rest:WatchCloud.client(config.firebase,()=>auth.currentUser?.getIdToken()||Promise.resolve(''),sessionAbort.signal)};
  await auth.authStateReady();scheduleSync(0);
 }catch(e){syncError=e.message||String(e);retrySync()}finally{cloudStarting=false;updateSyncDisplay()}
}
async function secureSignIn(){
 if(!cloud?.auth)return notify('Firebase is not connected yet.');
 try{await cloud.authmod.signInWithPopup(cloud.auth,new cloud.authmod.GoogleAuthProvider());if(unsub){unsub();unsub=null}hasServerSnapshot=false;syncVerified=false;localSaveError='';syncError='';scheduleSync(0);if(view==='settings')renderSettings();else if(view==='library'||view==='recommend')render();notify('Signed in for this page only.')}
 catch(e){notify('Sign-in failed: '+String(e.message||e))}
}
async function secureSignOut(){
 if(window.watchAccess){if(await flushNote(true)&&!localSaving){stopDeviceSession();location.replace('./?locked=owner')}return}
 if(!cloud?.auth||!await flushNote(true)||localSaving)return;
 if(unsub){unsub();unsub=null}
 await cloud.authmod.signOut(cloud.auth);installCloudRows(new Map());hasServerSnapshot=false;syncVerified=false;render();scheduleSync(0);
}
function pushRecord(){queueCatalogue()}
window.addEventListener('online',()=>{if($('watchLoading')){syncError='';refreshWatchLoading()}scheduleSync(0);queueCatalogue(0)});
window.addEventListener('offline',()=>{syncVerified=false;updateSyncDisplay()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&storageReady&&!endingDeviceSession&&!checkIdle()){if(!window.watchAccess||!syncVerified)scheduleSync(0);queueCatalogue(0)}});

const UPGRADE_CSS="\n.up-sync{margin-left:auto;font-size:11px;color:var(--muted);white-space:nowrap}.up-sync[data-state=ok]{color:var(--accent)}.up-sync+.header-action{margin-left:0}.up-library-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0}.up-library-controls select{width:auto;max-width:100%}.up-size{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)}.up-size input{width:100px;padding:0;accent-color:var(--accent)}.up-title-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px;margin:12px 0}.up-title-card{background:var(--panel);border:1px solid var(--line);border-radius:14px;min-width:0;overflow:hidden;display:flex;flex-direction:column}.up-title-open{display:flex;gap:12px;text-align:left;align-items:flex-start;padding:12px;width:100%;background:transparent;border:0;border-radius:0;flex:1;font-weight:400}.up-title-text{min-width:0;flex:1;overflow-wrap:anywhere}.up-title-open .poster{flex:none;width:78px}.up-card-actions{display:flex;gap:5px;padding:7px 9px;border-top:1px solid var(--line);flex-wrap:wrap}.up-card-actions button{font-size:11px;padding:6px 8px}.up-title-grid.poster{grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--poster-size)),1fr))}.up-title-grid.poster .up-title-open{display:block}.up-title-grid.poster .poster{width:100%;aspect-ratio:2/3;margin-bottom:9px}.up-title-grid.list{grid-template-columns:1fr}.up-title-grid.list .up-title-card{flex-direction:row}.up-title-grid.list .up-title-open .poster{width:44px}.up-title-grid.list .up-card-actions{align-items:center;border-top:0}.up-title-grid.detail{grid-template-columns:repeat(auto-fill,minmax(min(100%,380px),1fr))}.up-title-grid.detail .poster{width:110px}.up-library-section{margin:14px 0}.up-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px}.up-tiles .panel{margin:0}.up-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin:14px 0;text-align:center}.up-day{min-height:70px;display:flex;flex-direction:column;align-items:flex-start;gap:5px;padding:8px;min-width:0;background:var(--panel2)}.up-day .meta{font-size:10px;overflow-wrap:anywhere;text-align:left}.up-day.today{border-color:var(--accent);color:var(--accent)}.up-day.blank{background:transparent;border:0}.up-checks{display:flex;flex-wrap:wrap;gap:12px;margin:14px 0}.up-checks label,.up-checkline{display:flex;align-items:center;gap:8px}.up-checks input,.up-checkline input{width:19px;height:19px;flex:none;accent-color:var(--accent)}.up-statbar{display:grid;grid-template-columns:minmax(65px,1fr) minmax(50px,2fr) auto;gap:9px;align-items:center;font-size:12px;margin:12px 0}.up-statbar span{overflow-wrap:anywhere}.up-cast{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:9px;margin:12px 0}.up-cast>div{padding:9px;background:var(--panel2);border-radius:8px}.up-note{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--panel);display:flex;flex-direction:column;min-width:0}.up-note .note-card{border:0;background:transparent;border-radius:0;width:100%;flex:1}.up-note.green{background:#20392f}.up-note.blue{background:#1e304d}.up-note.purple{background:#362945}.up-note.amber{background:#3c3320}.up-note.rose{background:#412a35}.up-format{gap:5px}.up-format button{padding:6px 9px;font-size:12px}.up-rich-preview{white-space:pre-wrap;overflow-wrap:anywhere;padding:12px 0;min-height:30px}.up-rich-preview mark{background:#e5ce70;color:#161616}.up-rich-preview .up-checkline{margin:5px 0}.up-full-note{width:calc(100% - 12px);max-height:96dvh;height:96dvh}.up-full-note .note-editor{min-height:50dvh}.up-stats{margin-bottom:8px}[hidden]{display:none!important}\n@media(max-width:720px){.up-sync{font-size:10px}.up-title-grid,.up-title-grid.detail{grid-template-columns:1fr}.up-title-grid.poster{grid-template-columns:repeat(2,minmax(0,1fr))}.up-title-grid.list .up-title-card{flex-direction:column}.up-title-grid.list .up-card-actions{border-top:1px solid var(--line)}.up-day{padding:5px;min-height:54px}.up-day .meta{font-size:9px}.up-library-controls select{max-width:100%;flex:1}.up-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.up-size input{width:75px}.up-size{font-size:11px}.up-card-actions button{padding:7px 8px}}\n";

/* Personal workspace upgrade. Existing record IDs, storage keys and sync protocol are retained. */
const APPEARANCE_CSS="\n/* Appearance studio: semantic colours, independent visual styles and density. */\n:root{--accent-ink:#14251c;--accent-soft:#27382f;--input-bg:#111620;--danger:#ffb2b2;--workspace-gap:12px;--workspace-pad:16px}\nbody{background:var(--bg);color:var(--text)}\nbutton,input,select,textarea{color:var(--text);border-color:var(--line)}\ninput,select,textarea{background:var(--input-bg)}\nbutton.primary,.tabs button.active{background:var(--accent);color:var(--accent-ink);border-color:transparent}\nbutton.danger,.error{color:var(--danger)}\n.nav button.active,.np-cat.active,.bottom button.active,.watching-shortcut.has-releases,.release-stat.has-releases,.tag:not(.neutral),.np-card-category{background:var(--accent-soft);color:var(--accent);border-color:var(--line)}\n.tag.neutral,.np-card-category.uncategorized,.poster{background:var(--panel2);color:var(--muted)}\n.bar{background:var(--line)}.bar i{background:var(--accent2)}\n.filter-options button.active .filter-desc{color:var(--accent-ink)}\n.season,.progress-row{background:var(--input-bg)}.episode{border-color:var(--line)}\n.toast{background:var(--accent);color:var(--accent-ink)}\n.menu-strip,.appbar{background:var(--bg)}.bottom{background:var(--panel)}\n.mark{background:var(--accent);color:var(--accent-ink)}\nbutton:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--accent2);outline-offset:2px}\n.panel,.stat,.card,.note-card,.up-note,.up-title-card,.np-sidebar,.empty,.up-day,.filter-panel,.watching-shortcut{border-radius:var(--radius)}\n.up-title-grid,.up-tiles,.note-grid,.grid,.stats{gap:var(--workspace-gap)}\n.panel{padding:var(--workspace-pad)}\n.up-title-open{padding:calc(var(--workspace-pad) * .78)}\n.up-title-card:hover,.up-note:hover{border-color:var(--accent2)}\n.up-title-open .poster{border-radius:calc(var(--radius) * .6)}\n.np-main .note-card{padding:var(--workspace-pad)}\n[data-scheme=\"light\"] .up-note.green{background:#e0f2e5}\n[data-scheme=\"light\"] .up-note.blue{background:#e2ebfc}\n[data-scheme=\"light\"] .up-note.purple{background:#eee4f9}\n[data-scheme=\"light\"] .up-note.amber{background:#f9edd5}\n[data-scheme=\"light\"] .up-note.rose{background:#f9e0e8}\n[data-scheme=\"light\"] dialog{box-shadow:0 20px 70px #17233238}\n[data-scheme=\"light\"] dialog::backdrop{background:#27354c68}\n[data-scheme=\"light\"] .filter-options button:not(.active){background:var(--panel);color:var(--text)}\n[data-density=\"compact\"]{--workspace-gap:7px;--workspace-pad:10px}\n[data-density=\"compact\"] .main{padding-top:6px}\n[data-density=\"compact\"] .up-title-open .poster{width:60px}\n[data-density=\"compact\"] .up-title-grid.poster .poster{width:100%}\n[data-density=\"compact\"] .historyline{padding-block:8px}\n[data-density=\"compact\"] .toolbar{margin-block:8px}\n[data-density=\"compact\"] .np-main .note-card{min-height:110px}\n[data-density=\"spacious\"]{--workspace-gap:19px;--workspace-pad:23px}\n[data-density=\"spacious\"] .up-title-open .poster{width:100px}\n[data-density=\"spacious\"] .up-title-grid.poster .poster{width:100%}\n[data-density=\"spacious\"] .historyline{padding-block:18px}\n[data-font=\"rounded\"] body{font-family:ui-rounded,\"Segoe UI\",system-ui,sans-serif}\n[data-font=\"serif\"] body{font-family:Georgia,\"Times New Roman\",serif}\n[data-font=\"mono\"] body{font-family:ui-monospace,Consolas,monospace;font-size:14px}\n[data-design=\"minimal\"] .panel,[data-design=\"minimal\"] .up-title-card,[data-design=\"minimal\"] .up-note,[data-design=\"minimal\"] .stat{box-shadow:none}\n[data-design=\"minimal\"] button{border-radius:5px}\n[data-design=\"minimal\"] .up-card-actions{background:var(--bg)}\n[data-design=\"minimal\"] .poster{border-radius:3px}\n[data-design=\"cinema\"] .up-title-card{box-shadow:0 7px 20px #0002}\n[data-design=\"cinema\"] .up-title-open{background:linear-gradient(135deg,var(--panel),var(--panel2))}\n[data-design=\"cinema\"] .up-title-grid.poster .up-title-open{padding:0}\n[data-design=\"cinema\"] .up-title-grid.poster .poster{border-radius:0;margin:0;display:block}\n[data-design=\"cinema\"] .up-title-grid.poster .up-title-text{padding:12px}\n[data-design=\"cinema\"] .up-title-text h3{font-size:17px;font-weight:750}\n[data-design=\"cinema\"] .up-library-section h3{font-size:18px;letter-spacing:-.3px}\n[data-design=\"glass\"] body{background:radial-gradient(ellipse at 100% 0%,var(--accent-soft),transparent 45%),var(--bg);background-attachment:fixed}\n[data-design=\"glass\"] .panel,[data-design=\"glass\"] .stat,[data-design=\"glass\"] .up-title-card,[data-design=\"glass\"] .np-sidebar,[data-design=\"glass\"] .watching-shortcut{background:linear-gradient(145deg,var(--panel2),var(--panel));box-shadow:0 8px 25px #00000013}\n[data-design=\"glass\"] .menu-strip{background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(15px)}\n[data-design=\"glass\"] button{border-radius:14px}\n[data-design=\"editorial\"] h2,[data-design=\"editorial\"] h3{font-family:Georgia,\"Times New Roman\",serif;font-weight:600;letter-spacing:-.2px}\n[data-design=\"editorial\"] .panel,[data-design=\"editorial\"] .up-title-card,[data-design=\"editorial\"] .up-note{border-width:1px 0;border-radius:0}\n[data-design=\"editorial\"] .up-title-card{border-top:3px solid var(--line)}\n[data-design=\"editorial\"] button,[data-design=\"editorial\"] .poster{border-radius:2px}\n[data-design=\"dashboard\"] .stat,[data-design=\"dashboard\"] .watching-shortcut{border-left:3px solid var(--accent)}\n[data-design=\"dashboard\"] .panel h3:first-child{border-bottom:1px solid var(--line);padding-bottom:9px;margin-bottom:10px}\n[data-design=\"dashboard\"] .up-title-card{border-top:2px solid var(--accent2)}\n[data-design=\"dashboard\"] .up-card-actions{background:var(--panel2)}\n[data-design=\"dashboard\"] button{border-radius:6px}\n/* Never reintroduce a gap beside the edge menu. */\n.menu-strip-inner{padding-left:0;padding-block:0}\n.menu-strip-inner>.menu-toggle{align-self:stretch;height:auto;min-height:54px;border-left:0;border-radius:0 10px 10px 0}\n.design-settings{padding:clamp(13px,2vw,24px)}\n.design-settings .split{align-items:flex-start;flex-wrap:wrap}\n.design-subtitle{margin:23px 0 10px}\n.theme-gallery,.design-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,170px),1fr));gap:10px}\n.design-theme,.design-choice{display:flex;flex-direction:column;text-align:left;overflow:hidden;background:var(--panel);border:1px solid var(--line);padding:0;gap:0;min-width:0;border-radius:12px}\n.design-theme.selected,.design-choice.selected{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}\n.theme-sample{background:var(--sample-bg);color:var(--sample-text);display:block;width:100%;height:96px;padding:8px}\n.sample-top{display:flex;align-items:center;gap:6px;font-size:10px;border-bottom:1px solid var(--sample-line);padding-bottom:4px}\n.sample-menu{font-size:14px;line-height:1}.sample-dot{margin-left:auto;width:6px;height:6px;border-radius:50%;background:var(--sample-accent)}\n.sample-inner{display:flex;gap:7px;margin-top:7px;background:var(--sample-panel);border:1px solid var(--sample-line);border-radius:5px;padding:5px}\n.sample-poster{width:25px;height:36px;border-radius:3px;background:linear-gradient(150deg,var(--sample-accent),var(--sample-panel2));flex:none}\n.sample-lines{display:flex;flex-direction:column;gap:4px;flex:1;align-items:flex-start;min-width:0}\n.sample-lines i{height:3px;width:75%;background:var(--sample-text);opacity:.75;border-radius:4px}.sample-lines i:nth-child(2){width:45%;opacity:.5}\n.sample-lines i.sample-progress{background:var(--sample-accent);width:60%;opacity:1}\n.sample-lines b{font-size:7px;line-height:1.2;color:var(--sample-ink);background:var(--sample-accent);padding:2px 5px;border-radius:2px}\n.theme-label{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 10px;width:100%;font-size:12px}\n.theme-label .meta{font-size:10px;white-space:nowrap}\n.design-choice{padding:10px;gap:5px;font-size:13px}\n.design-choice .meta{font-weight:400;line-height:1.4}\n.design-mini{display:flex;gap:5px;height:40px;align-items:stretch;width:100%;padding:5px;background:var(--bg);border:1px solid var(--line);border-radius:6px}\n.design-mini i{flex:1;background:var(--panel2);border:1px solid var(--line);border-radius:5px}\n.mini-minimal i{border-radius:1px;background:var(--panel)}.mini-cinema i{background:linear-gradient(135deg,var(--accent-soft),var(--panel2));border-radius:3px}.mini-cinema i:first-child{flex:1.8}\n.mini-glass i{background:linear-gradient(135deg,var(--panel2),var(--accent-soft));border-radius:8px}.mini-editorial i{border-radius:0;border-width:2px 0 1px}.mini-dashboard i{border-top:3px solid var(--accent);border-radius:2px}\n.design-controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:12px;margin-top:12px}\n.design-controls input[type=color]{height:43px;padding:4px}\n@media(max-width:720px){.theme-gallery,.design-gallery{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.theme-label{flex-wrap:wrap;padding:7px}.theme-sample{height:92px}.design-settings .split button{font-size:12px}.panel{padding: min(var(--workspace-pad),16px)}.up-title-grid{gap:var(--workspace-gap)}.up-title-grid.list .up-title-open .poster{width:48px}}\n@media(prefers-reduced-motion:no-preference){.design-theme,.design-choice,.up-title-card,.up-note{transition:border-color .15s,box-shadow .15s}}\n";
const themes={
  "slate": {
    "name": "Dark Slate",
    "group": "Dark",
    "bg": "#10131b",
    "panel": "#191e29",
    "panel2": "#222938",
    "line": "#30394b",
    "text": "#f5f6fa",
    "muted": "#aab4c6",
    "accent": "#b4e4cb",
    "accent2": "#8ecfb0"
  },
  "black": {
    "name": "AMOLED Black",
    "group": "Dark",
    "bg": "#050505",
    "panel": "#111111",
    "panel2": "#1b1b1b",
    "line": "#333333",
    "text": "#f5f5f5",
    "muted": "#b2b2b2",
    "accent": "#d1efdd",
    "accent2": "#96c9a9"
  },
  "midnight": {
    "name": "Midnight Blue",
    "group": "Dark",
    "bg": "#0b1324",
    "panel": "#142039",
    "panel2": "#1d2d49",
    "line": "#344663",
    "text": "#eef4ff",
    "muted": "#aabbd8",
    "accent": "#c0d8ff",
    "accent2": "#89b6f5"
  },
  "plum": {
    "name": "Dark Plum",
    "group": "Dark",
    "bg": "#191321",
    "panel": "#241c31",
    "panel2": "#302440",
    "line": "#4e3d61",
    "text": "#f8efff",
    "muted": "#c6b6d6",
    "accent": "#e6c2ff",
    "accent2": "#c995f1"
  },
  "graphite": {
    "name": "Graphite",
    "group": "Dark",
    "bg": "#151618",
    "panel": "#202226",
    "panel2": "#2c2e33",
    "line": "#44474e",
    "text": "#f1f2f5",
    "muted": "#b5b9c3",
    "accent": "#e5e7eb",
    "accent2": "#b9c2d0"
  },
  "ocean": {
    "name": "Deep Ocean",
    "group": "Dark",
    "bg": "#071b24",
    "panel": "#102b37",
    "panel2": "#1b3947",
    "line": "#315566",
    "text": "#edfaff",
    "muted": "#a8c9d6",
    "accent": "#7de3ed",
    "accent2": "#55c6d6"
  },
  "forest": {
    "name": "Evergreen",
    "group": "Dark",
    "bg": "#101d17",
    "panel": "#1b2c23",
    "panel2": "#263b2e",
    "line": "#405947",
    "text": "#f0f8ee",
    "muted": "#b0c9b3",
    "accent": "#bce6a6",
    "accent2": "#92cc83"
  },
  "burgundy": {
    "name": "Cinema Red",
    "group": "Dark",
    "bg": "#1b1117",
    "panel": "#291a22",
    "panel2": "#392630",
    "line": "#593742",
    "text": "#fff0f2",
    "muted": "#d1b0ba",
    "accent": "#ff9eac",
    "accent2": "#f68092"
  },
  "espresso": {
    "name": "Espresso",
    "group": "Dark",
    "bg": "#1b1510",
    "panel": "#2a211a",
    "panel2": "#392c22",
    "line": "#5a4635",
    "text": "#fff4e5",
    "muted": "#d0bda8",
    "accent": "#f2ce9a",
    "accent2": "#e1ae6c"
  },
  "cobalt": {
    "name": "Royal Indigo",
    "group": "Dark",
    "bg": "#11152c",
    "panel": "#1b2140",
    "panel2": "#282e50",
    "line": "#434c76",
    "text": "#f3f2ff",
    "muted": "#bdc4e2",
    "accent": "#b5b4ff",
    "accent2": "#a0a7f9"
  },
  "neon": {
    "name": "Cyber Teal",
    "group": "Dark",
    "bg": "#071415",
    "panel": "#102122",
    "panel2": "#183031",
    "line": "#2e5151",
    "text": "#e5fffa",
    "muted": "#a3ceca",
    "accent": "#65f5c8",
    "accent2": "#46d8ae"
  },
  "paper": {
    "name": "Cloud White",
    "group": "Light",
    "bg": "#f3f5f8",
    "panel": "#ffffff",
    "panel2": "#e9edf3",
    "line": "#c4cdd9",
    "text": "#202a38",
    "muted": "#4f5d70",
    "accent": "#185f96",
    "accent2": "#246caa"
  },
  "sand": {
    "name": "Warm Sand",
    "group": "Light",
    "bg": "#f5efe5",
    "panel": "#fffcf6",
    "panel2": "#eee3d3",
    "line": "#d7c6b0",
    "text": "#392d25",
    "muted": "#6c594b",
    "accent": "#855021",
    "accent2": "#935c2b"
  },
  "lavender": {
    "name": "Lavender Mist",
    "group": "Light",
    "bg": "#f1eef9",
    "panel": "#fcfaff",
    "panel2": "#e8e1f4",
    "line": "#d3c8e6",
    "text": "#30223e",
    "muted": "#655674",
    "accent": "#674396",
    "accent2": "#7951ac"
  },
  "rose": {
    "name": "Rose Quartz",
    "group": "Light",
    "bg": "#faeff1",
    "panel": "#fffafb",
    "panel2": "#f4e1e5",
    "line": "#e3c5ce",
    "text": "#402a32",
    "muted": "#77525e",
    "accent": "#9a3d59",
    "accent2": "#ad4968"
  },
  "mint": {
    "name": "Soft Mint",
    "group": "Light",
    "bg": "#eaf4ed",
    "panel": "#fafffb",
    "panel2": "#dcece1",
    "line": "#bcd5c6",
    "text": "#223c30",
    "muted": "#456858",
    "accent": "#206548",
    "accent2": "#287656"
  }
};
const workspaceDesigns={"classic":{"name":"Classic","desc":"The original rounded workspace."},"minimal":{"name":"Minimal","desc":"Flat panels, small corners and clean lines."},"cinema":{"name":"Cinema","desc":"Rich contrast, dramatic cards and large poster artwork."},"glass":{"name":"Soft Glass","desc":"Subtle gradients and translucent surfaces."},"editorial":{"name":"Editorial","desc":"Fine rules, sharp corners and serif headlines."},"dashboard":{"name":"Dashboard","desc":"Structured cards with accent rails and compact controls."}};
const prefs=Object.assign({theme:'slate',layout:'compact',size:180,continue:true,summary:true,pinned:true,hiddenNav:[],order:[],accent:'',backup:true,design:'classic',density:'normal',font:'system'},config.workspace||{});
let collectionFilter='',noteShelf='active',calendarOffset=0,globalQuery='',noteSession=null,autosaveTimer=null,recSeq=0;
const BACKUP_KEY='watch-history-auto-backup-v1';
function lum(hex){
  const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function ratio(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function inkFor(color){return ratio(color,'#101010')>=ratio(color,'#ffffff')?'#101010':'#ffffff'}
function mixColor(a,b,w){return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-w)+parseInt(b.slice(i,i+2),16)*w).toString(16).padStart(2,'0')).join('')}
function safeAccent(accent,p){
  if(ratio(accent,p.panel)>=4.5&&ratio(accent,p.bg)>=4.5&&ratio(accent,p.panel2)>=4.5)return accent;
  const target=p.group==='Light'?'#101010':'#ffffff';
  for(let i=1;i<=20;i++){const c=mixColor(accent,target,i/20);if(ratio(c,p.panel)>=4.5&&ratio(c,p.bg)>=4.5&&ratio(c,p.panel2)>=4.5)return c}
  return p.accent;
}
function applyWorkspacePrefs(){
  const root=document.documentElement,p=themes[prefs.theme]||themes.slate;
  const requested=/^#[0-9a-f]{6}$/i.test(prefs.accent||'')?prefs.accent:p.accent;
  const accent=safeAccent(requested,p);
  const vars={bg:p.bg,panel:p.panel,panel2:p.panel2,line:p.line,text:p.text,muted:p.muted,accent,accent2:safeAccent(prefs.accent?accent:p.accent2,p),'accent-ink':inkFor(accent),'accent-soft':mixColor(p.panel,accent,p.group==='Light'?.12:.16),'input-bg':mixColor(p.bg,p.panel,p.group==='Light'?.7:.25),'danger':p.group==='Light'?'#a0243d':'#ffadb8','radius':({classic:18,minimal:6,cinema:12,glass:23,editorial:2,dashboard:8}[prefs.design]||18)+'px','poster-size':Math.max(120,Math.min(260,Number(prefs.size)||180))+'px'};
  for(const [k,v] of Object.entries(vars))root.style.setProperty('--'+k,v);
  root.style.colorScheme=p.group==='Light'?'light':'dark';
  root.dataset.theme=prefs.theme in themes?prefs.theme:'slate';
  root.dataset.scheme=p.group.toLowerCase();
  root.dataset.design=prefs.design in workspaceDesigns?prefs.design:'classic';
  root.dataset.density=['compact','normal','spacious'].includes(prefs.density)?prefs.density:'normal';
  root.dataset.font=['system','rounded','serif','mono'].includes(prefs.font)?prefs.font:'system';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',p.bg);
}
function selectTheme(k){if(!themes[k])return;prefs.accent='';setWorkspacePref('theme',k)}
function resetVisualDesign(){Object.assign(prefs,{theme:'slate',design:'classic',density:'normal',font:'system',accent:''});config.workspace=prefs;saveConfig();applyWorkspacePrefs();renderSettings();renderNav();notify('Appearance restored to defaults')}
function themePreview(k,p){
  const selected=prefs.theme===k,accent=safeAccent(p.accent,p);
  return '<button type="button" class="design-theme '+(selected?'selected':'')+'" data-theme-choice="'+esc(k)+'" aria-pressed="'+selected+'" onclick="selectTheme(this.dataset.themeChoice)"><span class="theme-sample" style="--sample-bg:'+p.bg+';--sample-panel:'+p.panel+';--sample-panel2:'+p.panel2+';--sample-line:'+p.line+';--sample-text:'+p.text+';--sample-accent:'+accent+';--sample-ink:'+inkFor(accent)+'"><span class="sample-top"><span class="sample-menu">≡</span><span>Library</span><span class="sample-dot"></span></span><span class="sample-inner"><span class="sample-poster"></span><span class="sample-lines"><i></i><i></i><i class="sample-progress"></i><b>Watched</b></span></span></span><span class="theme-label"><strong>'+esc(p.name)+'</strong><span class="meta">'+(selected?'Selected':p.group)+'</span></span></button>';
}
function designSettings(){
  const panel=document.createElement('section');panel.className='panel design-settings';
  panel.innerHTML='<div class="split"><div><h2>Appearance studio</h2><p class="muted">Choose a colour palette, interface design and reading density.</p></div><button class="ghost" onclick="resetVisualDesign()">Reset appearance</button></div>'+['Dark','Light'].map(group=>'<h3 class="design-subtitle">'+group+' themes</h3><div class="theme-gallery">'+Object.entries(themes).filter(([k,p])=>p.group===group).map(([k,p])=>themePreview(k,p)).join('')+'</div>').join('')+'<h3 class="design-subtitle">Interface designs</h3><div class="design-gallery">'+Object.entries(workspaceDesigns).map(([k,d])=>'<button class="design-choice '+(prefs.design===k?'selected':'')+'" data-style="'+k+'" aria-pressed="'+(prefs.design===k)+'" onclick="setWorkspacePref(\'design\',this.dataset.style)"><span class="design-mini mini-'+k+'"><i></i><i></i><i></i></span><strong>'+esc(d.name)+'</strong><span class="meta">'+esc(d.desc)+'</span></button>').join('')+'</div><div class="design-controls"><div class="field"><label for="densityChoice">Spacing</label><select id="densityChoice" onchange="setWorkspacePref(\'density\',this.value)">'+[['compact','Compact'],['normal','Comfortable'],['spacious','Spacious']].map(([k,l])=>'<option value="'+k+'" '+(prefs.density===k?'selected':'')+'>'+l+'</option>').join('')+'</select></div><div class="field"><label for="fontChoice">Typography</label><select id="fontChoice" onchange="setWorkspacePref(\'font\',this.value)">'+[['system','System sans-serif'],['rounded','Rounded sans-serif'],['serif','Serif'],['mono','Monospace']].map(([k,l])=>'<option value="'+k+'" '+(prefs.font===k?'selected':'')+'>'+l+'</option>').join('')+'</select></div><div class="field"><label for="customAccent">Custom accent colour</label><input type="color" id="customAccent" value="'+esc(/^#[0-9a-f]{6}$/i.test(prefs.accent||'')?prefs.accent:((themes[prefs.theme]||themes.slate).accent))+'" onchange="setWorkspacePref(\'accent\',this.value)"></div></div><div class="row"><button onclick="setWorkspacePref(\'accent\',\'\')">Use theme accent</button><button onclick="fullscreenWorkspace()">Toggle full screen</button></div><p class="notice">Appearance lasts for this page only. Custom colours are adjusted automatically when needed for text contrast.</p>';
  return panel;
}
function setWorkspacePref(key,value){prefs[key]=value;config.workspace=prefs;saveConfig();applyWorkspacePrefs();if(view==='library')renderLibrary();else if(view==='settings')renderSettings();renderNav()}
function renderNav(){
  const ordered=[...navs].sort((a,b)=>{let x=prefs.order.indexOf(a[0]),y=prefs.order.indexOf(b[0]);return (x<0?999:x)-(y<0?999:y)});
  $('nav').innerHTML=ordered.filter(([v])=>v==='settings'||v===view||!prefs.hiddenNav.includes(v)).map(([v,label])=>'<button class="'+(view===v?'active':'')+'" '+(view===v?'aria-current="page"':'')+' onclick="go(\''+v+'\')"><span>'+esc(label)+'</span><span class="nav-chevron" aria-hidden="true">›</span></button>').join('');
}
function render(){
  const extra={calendar:renderCalendar,collections:renderCollections,recommend:renderRecommendations,global:renderGlobal};
  if(extra[view]){$('currentSection').textContent=navs.find(x=>x[0]===view)?.[1]||'';extra[view]();}else old_render();
  renderNav();updateWorkspaceSync();
}
async function recordUpdate(t,quiet=false){
  const id=t.id,previous=db.items[id],deleted=db.deleted[id];
  const saved=await mutateLibrary(draft=>{
    if(draft.items[id]!==previous||draft.deleted[id]!==deleted)throw Error('This item changed. Reopen it and try again.');
    draft.items[id]={...t,updatedAt:localRecordStamp(previous,deleted)};delete draft.deleted[id];
  });
  if(!saved.ok)return false;pushRecord(id);if(!quiet)notify('Saved online');return true;
}
async function moveToTrash(id){
 const t=db.items[id];if(!t||t.trashedAt)return false;
 // An explicit Delete action proceeds without a confirmation dialog.
 if(!await deleteLocalRecord(id,t))return false;
 if(noteSession?.id===id){noteSession=null;clearTimeout(autosaveTimer)}
 await closeModal();render();notify('Deleted online');return true;
}
function removeItem(id){return moveToTrash(id)}
async function deleteNote(id){if(!await flushNote(true))return;return moveToTrash(noteSession?.id||id)}
function collections(){return Object.values(db.items).filter(t=>t.type==='collection').sort((a,b)=>a.title.localeCompare(b.title))}
function createCollection(){
  activeId=null;modal('New collection','<form id="collectionForm"><div class="field"><label for="collectionName">Name</label><input id="collectionName" maxlength="80" required></div><button class="primary">Create</button></form>');
  $('collectionForm').onsubmit=async e=>{e.preventDefault();const title=$('collectionName').value.trim();if(!title||collections().some(c=>c.title.toLowerCase()===title.toLowerCase()))return notify('Choose a unique collection name');if(await recordUpdate({id:'collection-'+uid(),type:'collection',title,addedAt:now()},true)){closeModal();render();notify('Collection created')}};
}
function collectionIds(t){return Array.isArray(t.collectionIds)?t.collectionIds:[]}
function chooseCollections(id){
  const t=db.items[id];if(!t)return;activeId=null;
  modal('Collections · '+t.title,'<div class="up-checks">'+collections().map(c=>'<label><input type="checkbox" value="'+esc(c.id)+'" '+(collectionIds(t).includes(c.id)?'checked':'')+'>'+esc(c.title)+'</label>').join('')+'</div><div class="row"><button class="primary" onclick="saveCollections(\''+esc(id)+'\')">Save</button><button onclick="createCollection()">New collection</button></div>');
}
async function saveCollections(id){const t=db.items[id];if(!t)return;const ids=[...$('modalBody').querySelectorAll('input:checked')].map(x=>x.value).filter(id=>collections().some(c=>c.id===id));if(await recordUpdate({...t,collectionIds:ids},true)){closeModal();render();notify('Collections saved')}}
function renameCollection(id){
  const c=db.items[id];if(c?.type!=='collection')return;activeId=null;
  modal('Rename collection','<form id="collectionForm"><div class="field"><label for="collectionName">Name</label><input id="collectionName" maxlength="80" value="'+esc(c.title)+'" required></div><button class="primary">Save</button></form>');
  $('collectionForm').onsubmit=async e=>{e.preventDefault();const title=$('collectionName').value.trim(),latest=db.items[id];if(!latest||!title||collections().some(x=>x.id!==id&&x.title.toLowerCase()===title.toLowerCase()))return notify('Choose a unique collection name');if(await recordUpdate({...latest,title},true)){closeModal();render();notify('Collection renamed')}};
}
async function deleteCollection(id){const c=db.items[id];if(c?.type!=='collection')return;if(!await deleteLocalRecord(id,c))return;if(collectionFilter===id)collectionFilter='';render()}
function openCollection(id){collectionFilter=id;filter='all';go('library')}
function renderCollections(){
  $('main').innerHTML=renderPageHeader('','Collections','','<button class="primary" onclick="createCollection()">+ Collection</button>')+'<div class="up-tiles">'+(collections().map(c=>'<div class="panel"><h3>'+esc(c.title)+'</h3><p class="muted">'+all().filter(t=>collectionIds(t).includes(c.id)).length+' titles</p><div class="row"><button class="primary" data-id="'+esc(c.id)+'" onclick="openCollection(this.dataset.id)">Open</button><button data-id="'+esc(c.id)+'" onclick="renameCollection(this.dataset.id)">Rename</button><button class="danger ghost" data-id="'+esc(c.id)+'" onclick="deleteCollection(this.dataset.id)">Delete</button></div></div>').join('')||'<div class="empty">Create a collection, then assign titles from their details.</div>')+'</div>';
}
async function toggleTitlePin(id){const t=db.items[id];if(!t)return;if(await recordUpdate({...t,pinned:!t.pinned},true)){render();if(activeId===id)renderDetail(id,true);notify(t.pinned?'Title unpinned':'Title pinned')}}
// Visual status only. Viewing records and progress logic remain unchanged.
function viewingHighlight(t,i=t?info(t):null){
 if(!t||!i||!i.started)return {cls:'',label:''};
 if(t.type==='movie'||i.done)return {cls:'viewed-complete',label:'WATCHED'};
 if(!i.next)return {cls:'viewed-complete',label:'WATCHED · ALL RELEASED'};
 return {cls:'viewed-partial',label:'PARTIALLY WATCHED'};
}
function viewingBadge(t,i=t?info(t):null){
 const state=viewingHighlight(t,i);
 return state.label?'<span class="viewing-highlight-label '+state.cls+'">'+esc(state.label)+'</span>':'';
}
function viewingStateLabel(t,i){
 const badge=viewingBadge(t,i);
 return badge+(!badge||i.status==='On hold'||i.status==='Dropped'?'<span class="tag '+(i.started?'':'neutral')+'">'+esc(i.status)+'</span>':'');
}
function titleCard(t,quick=true){
  const i=info(t),id=esc(t.id),cs=collections().filter(c=>collectionIds(t).includes(c.id));
  return '<article class="up-title-card '+viewingHighlight(t,i).cls+'"><button class="up-title-open" data-id="'+id+'" onclick="openDetail(this.dataset.id)">'+poster(t)+'<div class="up-title-text"><h3>'+esc(t.title)+'</h3><div class="meta">'+(t.type==='movie'?'Movie':'TV show')+(t.year?' · '+esc(t.year):'')+'</div>'+viewingStateLabel(t,i)+releaseHTML(i)+(t.type==='tv'?'<div class="meta">'+i.watched+'/'+i.total+' episodes</div><div class="bar"><i style="width:'+(i.total?i.watched/i.total*100:0)+'%"></i></div>':'')+(cs.length?'<div class="meta">'+esc(cs.map(c=>c.title).join(' · '))+'</div>':'')+'</div></button><div class="up-card-actions"><button class="ghost" data-id="'+id+'" onclick="toggleTitlePin(this.dataset.id)" aria-label="'+(t.pinned?'Unpin':'Pin')+' title">'+(t.pinned?'Unpin':'Pin')+'</button><button class="ghost" data-id="'+id+'" onclick="chooseCollections(this.dataset.id)">Collection</button>'+(quick&&i.next&&i.status==='Watching'?'<button class="primary" data-id="'+id+'" data-ep="'+esc(i.next.id)+'" onclick="quickWatch(this.dataset.id,this.dataset.ep)">S'+i.next.season+' E'+i.next.number+' watched</button>':'')+(quick&&canBulkWatch(t)?watchedActionHTML(t,0,true):'')+'</div></article>';
}
function quickWatch(id,eid){const t=db.items[id];if(!t)return;if(t.type==='movie'){if(!t.movieWatched)toggleMovie(id)}else{const e=episodes(t).find(x=>x.id===eid);if(e&&!e.watched&&available(e))toggleEpisode(id,eid,true)}}
function libraryMediaView(type){
  if(!['all','tv','movie','Watchlist'].includes(type))return;
  collectionFilter='';query='';selectLibraryFilter(type);
}
function libraryMediaButtons(){
  const titles=all();
  return '<div class="media-switch" role="group" aria-label="Quick library filters">'+[['all','All titles',titles.length],['tv','TV Shows',titles.filter(t=>t.type==='tv').length],['movie','Movies',titles.filter(t=>t.type==='movie').length],['Watchlist','Watchlist',titles.filter(t=>info(t).status==='Watchlist').length]].map(([k,label,n])=>'<button type="button" class="media-tab '+(filter===k?'active':'')+'" aria-pressed="'+(filter===k)+'" data-type="'+k+'" onclick="libraryMediaView(this.dataset.type)"><span>'+label+'</span><strong>'+n+'</strong></button>').join('')+'</div>';
}
// Local to the Library view. These terms never enter the online catalogue query.
const savedTitleSearch={tv:'',movie:''};
function savedTitleKey(value){
  return String(value??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
}
function updateWatchedBoard(root){
  const bottom=root.querySelector('.watched-library-section');
  if(!bottom)return;
  const board=bottom.querySelector('.media-board');
  const sections=board.querySelectorAll('.media-section:not([hidden])');
  bottom.hidden=!sections.length;
  board.classList.toggle('one-media',sections.length===1);
  board.classList.toggle('two-media',sections.length===2);
  const count=board.querySelectorAll('.up-title-card:not([hidden])').length;
  bottom.querySelector('.watched-library-heading .meta').textContent=count+' '+(count===1?'title':'titles')+' · completed or caught up';
}
function bindSavedTitleSearch(root,kind){
  // A watched-only view has just one section. Give it the same search control.
  const [section,watched]=root.querySelectorAll('.media-'+kind);
  if(!section)return;
  const heading=section.querySelector('.media-section-heading'),count=heading.querySelector('.meta');
  const label=kind==='tv'?'TV shows':'movies',initialCount=count.textContent;
  const empty=section.querySelector('.media-empty'),featured=section.querySelector('.media-featured');
  heading.insertAdjacentHTML('afterend',`
    <div class="saved-title-search">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6" stroke-linecap="round"/></svg>
      <input id="saved-${kind}-search" type="search" aria-label="Search saved ${label}" placeholder="Search saved ${label}…" autocomplete="off" spellcheck="false">
      <button type="button" aria-label="Clear saved ${label} search" hidden>×</button>
    </div>
    <p class="saved-no-results" hidden>No saved ${label} match this search.</p>`);
  const input=$('saved-'+kind+'-search'),clear=input.nextElementSibling;
  const noResults=section.querySelector('.saved-no-results');
  count.setAttribute('role','status');
  input.value=savedTitleSearch[kind];
  const watchedGrid=watched?.querySelector('.up-title-grid');
  const matches=document.createElement('div');
  matches.className='media-featured saved-watched';
  matches.innerHTML='<h3>Already watched</h3>';
  matches.hidden=true;
  if(watchedGrid)section.append(matches);
  // Index only the cards allowed by the selected filters. Reuse their nodes and actions.
  const cards=[...section.querySelectorAll('.up-title-card'),...(watched?.querySelectorAll('.up-title-card')||[])].map(card=>{
    const t=db.items[card.querySelector('.up-title-open').dataset.id];
    const names=[t.title,...(Array.isArray(t.aliases)?t.aliases:[])];
    return {card,keys:names.map(name=>savedTitleKey(name)+(t.year||''))};
  });
  function filterSaved(){
    savedTitleSearch[kind]=input.value;
    const term=savedTitleKey(input.value),searching=!!input.value.trim();
    clear.hidden=!input.value;
    let found=0;
    for(const {card,keys} of cards){
      card.hidden=searching&&(!term||!keys.some(key=>key.includes(term)));
      if(!card.hidden)found++;
    }
    if(watchedGrid){
      // Keep watched matches close to this input, even when the other list is very long.
      const target=searching?matches:watched;
      if(watchedGrid.parentElement!==target)target.append(watchedGrid);
      watched.hidden=searching;
      matches.hidden=!searching||!watchedGrid.querySelector('.up-title-card:not([hidden])');
    }
    if(featured)featured.hidden=!featured.querySelector('.up-title-card:not([hidden])');
    if(empty)empty.hidden=searching;
    noResults.hidden=!searching||found>0;
    count.textContent=searching?found+' of '+cards.length+' saved':initialCount;
    updateWatchedBoard(root);
  }
  input.oninput=filterSaved;
  clear.onclick=()=>{input.value='';filterSaved();input.focus({preventScroll:true})};
  if(input.value)filterSaved();
}
function librarySection(label,rows,kind,layout,empty=true,watchedSection=false){
  const isFiltered=!!query||!!collectionFilter||!['all','tv','movie'].includes(filter);
  const featured=!isFiltered&&!watchedSection?rows.filter(t=>(prefs.pinned&&t.pinned)||(kind==='tv'&&prefs.continue&&info(t).status==='Watching')):[];
  const ids=new Set(featured.map(t=>t.id));
  const regular=rows.filter(t=>!ids.has(t.id));
  const grid=list=>'<div class="up-title-grid '+layout+'">'+list.map(t=>titleCard(t)).join('')+'</div>';
  const groups=(featured.length?'<div class="media-featured"><h3>'+(kind==='tv'?'Pinned & continue watching':'Pinned movies')+'</h3>'+grid(featured)+'</div>':'')+(regular.length?grid(regular):'');
  const add='<button type="button" class="ghost media-add" data-kind="'+kind+'" onclick="go(\'discover\');searchKind=this.dataset.kind;$(\'catalogType\').value=searchKind">+ Add '+(kind==='tv'?'show':'movie')+'</button>';
  return '<section class="media-section media-'+kind+'" aria-label="'+esc(label)+'"><div class="media-section-heading"><div><h2>'+esc(label)+'</h2><span class="meta">'+rows.length+' '+(rows.length===1?'title':'titles')+'</span></div>'+(watchedSection?'':add)+'</div>'+(rows.length?groups:empty?'<div class="empty media-empty"><p>No '+(kind==='tv'?'TV shows':'movies')+(isFiltered?' match the current filters.':' in your library yet.')+'</p></div>':'')+'</section>';
}
function renderLibrary(){
  if(!hasServerSnapshot){renderWatchLoading();return}
  const focused=document.activeElement;
  const restore=focused?.closest('.saved-title-search')?{id:focused.id,start:focused.selectionStart,end:focused.selectionEnd}:null;
  old_renderLibrary();
  const main=$('main'),toolbar=main.querySelector('.toolbar'),summary=main.querySelector('.watching-summary');
  if(toolbar){const media=document.createElement('div');media.innerHTML=libraryMediaButtons();if(summary){summary.before(media);media.before(toolbar)}else toolbar.before(media)}
  if(summary){if(!prefs.summary)summary.hidden=true;else{const a=all(),n=a.filter(t=>{const i=info(t);return i.newSeason||i.newEpisodes}).length;const b=document.createElement('button');b.className='watching-shortcut '+(n?'has-releases ':'')+(filter==='new'?'summary-selected':'');b.onclick=()=>{collectionFilter='';query='';selectLibraryFilter('new')};b.innerHTML='<span class="watching-count">'+n+'</span><span class="watching-summary-text"><strong>New Releases</strong><span class="meta">Newly available episodes and seasons</span></span>';summary.appendChild(b);summary.style.gridTemplateColumns='repeat(3,minmax(0,1fr))'}}
  if(toolbar){const extra=document.createElement('div');extra.className='up-library-controls';extra.innerHTML='<label class="sr-only" for="layoutMode">Library layout</label><select id="layoutMode" onchange="setWorkspacePref(\'layout\',this.value)"><option value="compact">Compact cards</option><option value="poster">Poster grid</option><option value="list">List</option><option value="detail">Detailed cards</option></select><select aria-label="Collection filter" onchange="collectionFilter=this.value;renderCards()"><option value="">All collections</option>'+collections().map(c=>'<option value="'+esc(c.id)+'" '+(collectionFilter===c.id?'selected':'')+'>'+esc(c.title)+'</option>').join('')+'</select><button onclick="go(\'collections\')">Collections</button>';toolbar.after(extra);$('layoutMode').value=prefs.layout}
  if($('libraryCatalogueType'))$('libraryCatalogueType').value=librarySearchKind;
  // Bulk imports remain available in Recommendations, not on the main Library.
  if(query.trim())queueSearch(query,librarySearchKind,true);else{cancelSearch();setLibrarySearchMode(false)}
  if(restore?.id&&!query.trim()){
    const input=$(restore.id);
    if(input){input.focus({preventScroll:true});input.setSelectionRange(restore.start,restore.end)}
  }
}
// Keep watched titles in a separate bottom section, regardless of pin or sort.
function splitLibraryRows(rows){
  const active=[],watched=[];
  for(const t of rows)(viewingHighlight(t).cls==='viewed-complete'?watched:active).push(t);
  return {active,watched};
}
function libraryBoard(rows,layout,showTV,showMovies,watchedSection=false){
  const tv=rows.filter(t=>t.type==='tv'),movies=rows.filter(t=>t.type==='movie');
  const tvVisible=showTV&&(!watchedSection||tv.length>0),movieVisible=showMovies&&(!watchedSection||movies.length>0);
  return '<div class="media-board '+(tvVisible&&movieVisible?'two-media':'one-media')+'">'+(tvVisible?librarySection('TV Shows',tv,'tv',layout,true,watchedSection):'')+(movieVisible?librarySection('Movies',movies,'movie',layout,true,watchedSection):'')+'</div>';
}
function renderCards(){
  const root=$('cards');if(!root)return;
  if(view==='library'&&query.trim()){root.hidden=true;return}root.hidden=false;
  if($('upLibrarySections'))$('upLibrarySections').hidden=!!query||!!collectionFilter||filter!=='all';
  const rows=all().filter(t=>{const i=info(t);return(!collectionFilter||collectionIds(t).includes(collectionFilter))&&(!query||norm([t.title,t.year,...(t.aliases||[])].join(' ')).includes(norm(query)))&&(filter==='all'||filter===t.type||filter===i.status||(filter==='Completed'&&i.done)||(filter==='new'&&(i.newSeason||i.newEpisodes)))});
  rows.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(filter==='Watching'?Number(!!(info(b).newSeason||info(b).newEpisodes))-Number(!!(info(a).newSeason||info(a).newEpisodes)):0)||(sort==='title'?a.title.localeCompare(b.title):sort==='added'?String(b.addedAt||'').localeCompare(String(a.addedAt||'')):String(info(b).last||b.addedAt||'').localeCompare(String(info(a).last||a.addedAt||''))));
  const layout=['compact','poster','list','detail'].includes(prefs.layout)?prefs.layout:'compact';
  const showTV=filter!=='movie',showMovies=filter!=='tv'&&filter!=='Watching'&&filter!=='new';
  const {active,watched}=splitLibraryRows(rows);
  const activeBoard=active.length||!watched.length?libraryBoard(active,layout,showTV,showMovies):'';
  const bottom=watched.length?'<section class="watched-library-section" aria-labelledby="watchedLibraryHeading"><div class="watched-library-heading"><h2 id="watchedLibraryHeading">Already watched</h2><span class="meta">'+watched.length+' '+(watched.length===1?'title':'titles')+' · completed or caught up</span></div>'+libraryBoard(watched,layout,showTV,showMovies,true)+'</section>':'';
  root.innerHTML=activeBoard+bottom;
  bindSavedTitleSearch(root,'tv');
  bindSavedTitleSearch(root,'movie');
}
function releaseEvents(){
  const out=[];
  for(const t of all()){
    if(t.type==='movie'&&/^\d{4}-\d{2}-\d{2}$/.test(t.releaseDate||''))out.push({id:t.id+'-movie',title:t.title,date:t.releaseDate,detail:'Movie release',t});
    if(t.type==='tv'){
      for(const e of episodes(t))if(!e.watched&&/^\d{4}-\d{2}-\d{2}$/.test(e.airdate||''))out.push({id:e.id,title:t.title,date:e.airdate,detail:'S'+e.season+' E'+e.number+' · '+e.title,t});
      for(const [n,d] of Object.entries(t.seasonPremieres||{}))if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=today()&&!out.some(x=>x.t.id===t.id&&x.date===d&&x.detail.startsWith('S'+n+' E1 ')))out.push({id:t.id+'-season-'+n,title:t.title,date:d,detail:'Season '+n+' premiere',t});
    }
  }
  return out.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));
}
function releaseRow(e){const days=Math.round((Date.parse(e.date+'T00:00:00Z')-Date.parse(today()+'T00:00:00Z'))/86400000);return '<div class="historyline"><div class="grow"><strong>'+esc(e.title)+'</strong><div class="meta">'+esc(e.detail)+' · '+esc(displayAirdate(e.date))+(days>0?' · '+days+' days':days===0?' · Today':'')+'</div></div><button class="ghost" data-id="'+esc(e.t.id)+'" onclick="openDetail(this.dataset.id)">Open</button></div>'}
function renderCalendar(){
  const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+calendarOffset);const y=d.getFullYear(),m=d.getMonth(),prefix=y+'-'+String(m+1).padStart(2,'0'),count=new Date(y,m+1,0).getDate(),offset=(d.getDay()+6)%7,events=releaseEvents(),month=events.filter(e=>e.date.startsWith(prefix));
  const cells=Array.from({length:Math.ceil((offset+count)/7)*7},(_,i)=>{const day=i-offset+1;if(day<1||day>count)return '<div class="up-day blank"></div>';const date=prefix+'-'+String(day).padStart(2,'0'),n=month.filter(e=>e.date===date).length;return '<button class="up-day '+(date===today()?'today':'')+'" data-date="'+date+'" onclick="calendarDay(this.dataset.date)"><strong>'+day+'</strong>'+(n?'<span class="meta">'+n+' release'+(n===1?'':'s')+'</span>':'')+'</button>'});
  $('main').innerHTML=renderPageHeader('','Release calendar','')+'<div class="panel"><div class="split"><button onclick="calendarOffset--;renderCalendar()" aria-label="Previous month">‹</button><h2>'+esc(d.toLocaleDateString(undefined,{month:'long',year:'numeric'}))+'</h2><button onclick="calendarOffset++;renderCalendar()" aria-label="Next month">›</button></div><div class="up-calendar">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>'<div class="meta">'+x+'</div>').join('')+cells.join('')+'</div><button class="ghost" onclick="calendarOffset=0;renderCalendar()">Today</button></div><div class="panel"><h3>Releases this month</h3>'+(month.map(releaseRow).join('')||'<p class="muted">No known releases this month.</p>')+'</div><div class="panel"><h3>Upcoming releases</h3>'+(events.filter(e=>e.date>=today()).slice(0,30).map(releaseRow).join('')||'<p class="muted">No upcoming release dates in your library.</p>')+'</div><p class="notice">Dates come from saved catalogue records and can change. Older movies may need their catalogue details refreshed.</p>';
}
function calendarDay(date){activeId=null;modal(displayAirdate(date),releaseEvents().filter(e=>e.date===date).map(releaseRow).join('')||'<p class="muted">No releases on this date.</p>')}
function viewingEvents(){
  return all().flatMap(t=>t.type==='movie'?(t.movieWatched?[{t,at:t.movieWatched.at,minutes:Number(t.runtime)||0}]:[]):episodes(t).filter(e=>e.watched).map(e=>({t,at:e.watched.at,minutes:Number(e.runtime)||Number(t.runtime)||0})));
}
function computeViewingStats(events){
  const dated=events.filter(x=>x.at&&Number.isFinite(Date.parse(x.at))),days=[...new Set(dated.map(x=>localDT(x.at).slice(0,10)))].sort(),months=Object.create(null),years=Object.create(null),genres=Object.create(null),titles=Object.create(null);let total=0,known=0,streak=0,longest=0,previous=null;
  for(const e of events){if(e.minutes>0){total+=e.minutes;known++}titles[e.t.title]=(titles[e.t.title]||0)+1;for(const g of Array.isArray(e.t.genres)?e.t.genres:[])genres[g]=(genres[g]||0)+1;if(e.at&&Number.isFinite(Date.parse(e.at))){const k=localDT(e.at).slice(0,7);const entry=months[k]||={count:0,minutes:0};entry.count++;entry.minutes+=e.minutes>0?e.minutes:0;years[k.slice(0,4)]=(years[k.slice(0,4)]||0)+1}}
  for(const d of days){const stamp=Date.parse(d+'T00:00:00Z');streak=previous!==null&&stamp-previous===86400000?streak+1:1;longest=Math.max(longest,streak);previous=stamp}
  return {total,known,longest,months,years,genres,titles,days:days.length,dated:dated.length};
}
function statBars(obj,suffix=''){const entries=Object.entries(obj).sort((a,b)=>b[1]-a[1]).slice(0,10),max=Math.max(1,...entries.map(x=>x[1]));return entries.map(([k,v])=>'<div class="up-statbar"><span>'+esc(k)+'</span><div class="bar"><i style="width:'+v/max*100+'%"></i></div><strong>'+v +esc(suffix)+'</strong></div>').join('')||'<p class="muted">Not enough data yet.</p>'}
function renderStatistics(){
  old_renderStatistics();const e=viewingEvents(),s=computeViewingStats(e),year=String(new Date().getFullYear());
  const section=document.createElement('section');section.innerHTML='<div class="row"><button onclick="refreshMissingRuntimes(this)">Refresh missing catalogue details</button></div><div class="stats up-stats"><div class="stat"><b>'+Math.round(s.total/60*10)/10+' h</b><span>Known viewing time</span></div><div class="stat"><b>'+s.longest+'</b><span>Longest daily streak</span></div><div class="stat"><b>'+(s.days?Math.round(s.dated/s.days*10)/10:0)+'</b><span>Items per active day</span></div><div class="stat"><b>'+ (s.years[year]||0)+'</b><span>Watched in '+year+'</span></div></div><p class="notice">Runtime available for '+s.known+' of '+e.length+' watched items. TV average runtime is used when an episode-specific value is unavailable.</p><div class="up-tiles"><div class="panel"><h3>Monthly activity</h3>'+statBars(Object.fromEntries(Object.entries(s.months).sort().slice(-12).map(([k,v])=>[k,v.count])))+'</div><div class="panel"><h3>Monthly known watch time (hours)</h3>'+statBars(Object.fromEntries(Object.entries(s.months).sort().slice(-12).map(([k,v])=>[k,Math.round(v.minutes/6)/10])),' h')+'</div><div class="panel"><h3>Yearly activity</h3>'+statBars(s.years)+'</div><div class="panel"><h3>Favourite genres</h3>'+statBars(s.genres)+'</div><div class="panel"><h3>Most watched titles</h3>'+statBars(s.titles)+'</div></div><div class="panel"><h3>'+year+' viewing recap</h3><p>'+ (s.years[year]||0)+' movies and episodes logged this year.</p><p>Most watched titles and genre breakdown are based on your saved viewing records.</p></div>';$('main').appendChild(section);
}
async function refreshMissingRuntimes(button){button.disabled=true;let n=0;const ids=all().filter(t=>(!t.runtime||t.type==='movie'&&!t.releaseDate)&&((t.source==='tmdb'&&movieCredential())||t.source==='maze')).slice(0,25).map(t=>t.id);try{for(const id of ids){try{await enrichTitle(id);n++}catch{}await new Promise(r=>setTimeout(r,250))}if(view==='statistics')renderStatistics();notify(n+' of '+ids.length+' catalogue records refreshed'+(ids.length===25?' · run again for more':''))}finally{button.disabled=false}}
function renderGlobal(){ $('main').innerHTML=renderPageHeader('','Global search','')+'<div class="toolbar"><input id="globalQuery" type="search" placeholder="Search titles, viewing notes and Notepad names…" value="'+esc(globalQuery)+'" oninput="globalQuery=this.value;globalResults()"></div><div id="globalResults"></div>';globalResults()}
function globalResults(){
  const q=globalQuery.trim().toLowerCase(),root=$('globalResults');if(!q){root.innerHTML='<div class="empty">Type to search across your workspace.</div>';return}
  const ts=all().filter(t=>[t.title,t.notes,...(t.aliases||[])].some(v=>String(v||'').toLowerCase().includes(q))),ns=allNotes().filter(t=>[t.title,noteCategoryName(t)].some(v=>String(v||'').toLowerCase().includes(q)));
  root.innerHTML='<div class="panel"><h3>Titles ('+ts.length+')</h3>'+ts.map(t=>'<div class="historyline '+viewingHighlight(t).cls+'"><div class="grow"><strong>'+esc(t.title)+'</strong>'+viewingBadge(t)+'</div><button data-id="'+esc(t.id)+'" onclick="openDetail(this.dataset.id)">Open</button></div>').join('')+'</div><div class="panel"><h3>Notes ('+ns.length+')</h3>'+ns.map(t=>'<div class="historyline"><div class="grow"><strong>'+esc(t.title)+'</strong><div class="meta">'+esc(noteCategoryName(t))+'</div></div><button data-id="'+esc(t.id)+'" onclick="go(\'notepad\');editNote(this.dataset.id)">Open</button></div>').join('')+'</div><button class="primary" onclick="const q=globalQuery;go(\'discover\');$(\'catalogQuery\').value=q;queueSearch(q,searchKind,true)">Search online catalogue</button>';
}
async function enrichTitle(id){
  const t=db.items[id];if(!t||t.trashedAt)return null;
  if(t.source==='tmdb'&&t.type==='movie'&&movieCredential()){
    const d=await tget('/movie/'+encodeURIComponent(t.externalId));
    const current=db.items[id];if(!current||current.trashedAt)return null;
    const patch={runtime:d.runtime||current.runtime||0,releaseDate:d.release_date||current.releaseDate||'',genres:(d.genres||[]).map(x=>x.name),overview:d.overview||'',poster:d.poster_path?'https://image.tmdb.org/t/p/w342'+d.poster_path:current.poster||''};
    if(Object.entries(patch).some(([k,v])=>JSON.stringify(current[k])!==JSON.stringify(v)))await recordUpdate({...current,...patch},true);
    return d;
  }
  if(t.source==='maze'){const d=await getJSON('https://api.tvmaze.com/shows/'+encodeURIComponent(t.externalId));const current=db.items[id];if(current&&!current.trashedAt){const patch={runtime:d.averageRuntime||d.runtime||0,genres:d.genres||current.genres||[]};if(Object.entries(patch).some(([k,v])=>JSON.stringify(current[k])!==JSON.stringify(v)))await recordUpdate({...current,...patch},true)}return d}
  return null;
}
function renderDetail(id,preserve=false){
  old_renderDetail(id,preserve);if(!$('modal').open||!db.items[id]||db.items[id].trashedAt)return;
  const t=db.items[id],box=document.createElement('div');box.className='panel';if(t.type==='tv'&&canBulkWatch(t)){const bulk=document.createElement('div');bulk.className='panel bulk-progress-panel';bulk.innerHTML='<div class="row">'+watchedActionHTML(t,0,true)+'<span class="meta">Every released episode across all seasons. Future episodes are not marked watched.</span></div>';$('modalBody').querySelector('.detailhero')?.after(bulk)}box.innerHTML='<h3>Explore & organize</h3><div class="row"><button data-id="'+esc(id)+'" onclick="toggleTitlePin(this.dataset.id)">'+(t.pinned?'Unpin':'Pin title')+'</button><button data-id="'+esc(id)+'" onclick="chooseCollections(this.dataset.id)">Collections</button><button data-id="'+esc(id)+'" onclick="loadTitleExtras(this.dataset.id,this)">Cast, trailers & where to watch</button></div><div id="titleExtras"></div>';
  $('modalBody').querySelector('.detailhero')?.after(box);
}
async function loadTitleExtras(id,button){
  const t=db.items[id],root=$('titleExtras');if(!t||!root)return;button.disabled=true;root.textContent='Loading catalogue details…';
  try{
    const detail=await enrichTitle(id);let tmId=t.source==='tmdb'?t.externalId:null,kind=t.type==='movie'?'movie':'tv',cast=[],providers=null,videos=[];
    if(t.source==='maze'){
      try{const c=await getJSON('https://api.tvmaze.com/shows/'+encodeURIComponent(t.externalId)+'/cast');cast=c.slice(0,12).map(x=>({name:x.person?.name,role:x.character?.name}))}catch{}
      if(movieCredential()&&detail?.externals?.imdb)try{const f=await tget('/find/'+encodeURIComponent(detail.externals.imdb)+'?external_source=imdb_id');tmId=f.tv_results?.[0]?.id||null}catch{}
    }
    if(tmId&&movieCredential()){
      const res=await Promise.allSettled([tget('/'+kind+'/'+tmId+'/credits'),tget('/'+kind+'/'+tmId+'/videos'),tget('/'+kind+'/'+tmId+'/watch/providers')]);
      if(res[0].status==='fulfilled')cast=res[0].value.cast?.slice(0,12).map(x=>({name:x.name,role:x.character}))||cast;
      if(res[1].status==='fulfilled')videos=(res[1].value.results||[]).filter(v=>v.site==='YouTube'&&['Trailer','Teaser'].includes(v.type)).slice(0,5);
      if(res[2].status==='fulfilled')providers=res[2].value.results?.CA||null;
    }
    if($('titleExtras')!==root)return;
    const providerNames=providers?[...new Set(['flatrate','rent','buy','free','ads'].flatMap(k=>(providers[k]||[]).map(p=>p.provider_name)))]:[];
    root.innerHTML='<h3>Cast</h3><div class="up-cast">'+(cast.map(c=>'<div><strong>'+esc(c.name)+'</strong><div class="meta">'+esc(c.role||'')+'</div></div>').join('')||'<p class="muted">No cast information available.</p>')+'</div><h3>Trailers</h3>'+(videos.map(v=>'<p><a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v='+encodeURIComponent(v.key)+'">'+esc(v.name)+'</a></p>').join('')||'<p><a target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query='+encodeURIComponent(t.title+' official trailer')+'">Search YouTube for trailers</a></p>')+'<h3>Where to watch in Canada</h3><p>'+esc(providerNames.join(', ')||'No provider information available.')+'</p>'+(safeUrl(providers?.link)?'<a target="_blank" rel="noopener" href="'+esc(safeUrl(providers.link))+'">Check provider details</a>':'')+'<p class="notice">Streaming data from JustWatch via TMDB. Availability may change.</p>';
  }catch(e){if($('titleExtras')===root)root.textContent='Catalogue details unavailable. Check your connection and TMDB key.'}finally{button.disabled=false}
}
const WATCHLIST_PICKS=[["tv","Severance","2022","Hidden institutions and identity",44933],["tv","Paradise","2025","Underground society and conspiracy",75030],["tv","Fallout","2024","Bunkers and a post-apocalyptic world",49041],["tv","Dark Matter","2024","Parallel lives and scientific mystery",61315],["tv","Foundation","2021","Civilization and the future",35951],["tv","3 Body Problem","2024","A civilization-scale scientific mystery",53277],["tv","FROM","2022","A town nobody can escape",54723],["tv","The Peripheral","2022","A concealed connection to the future",37781],["tv","The Last of Us","2023","Survival after civilization collapses",46562],["tv","Three-Body","2023","A Chinese science-fiction mystery",65038],["movie","Dune","2021","Power and survival in a distant civilization",438631],["movie","Dune: Part Two","2024","A struggle over the future of a civilization",693134],["movie","The Creator","2023","Artificial intelligence and hidden motives",670292],["movie","Mickey 17","2025","Identity and survival on another planet",696506],["movie","The Gorge","2025","A classified location conceals a threat",950396],["movie","Companion","2025","A relationship hides a science-fiction secret",1084199],["movie","They Cloned Tyrone","2023","A hidden government conspiracy",736769],["movie","Don't Worry Darling","2022","A seemingly perfect community hides a secret",619730],["movie","The Matrix Resurrections","2021","Manufactured reality and identity",624860],["movie","Alien: Romulus","2024","Science-fiction survival horror",945961]];
let suggestedImportBusy=false;
function suggestedExisting(p){
  const [kind,title,year]=p;
  return Object.values(db.items).find(t=>t?.type===kind&&[t.title,...(Array.isArray(t.aliases)?t.aliases:[])].some(v=>norm(v)===norm(title))&&(!t.year||String(t.year)===year));
}
let recentMovieHydrationBusy=false;const recentMovieHydrationTried=new Set();
function recentSeedId(p){return (p[0]==='tv'?'maze-':'tmdb-movie-')+p[4]}
function recentSeedMatches(a,b){
  if(!a||!b||a.type!==b.type)return false;
  if(a.id===b.id)return true;
  if(a.year&&b.year&&String(a.year)!==String(b.year))return false;
  const aa=[a.title,...(Array.isArray(a.aliases)?a.aliases:[])].map(norm).filter(Boolean);
  const bb=[b.title,...(Array.isArray(b.aliases)?b.aliases:[])].map(norm).filter(Boolean);
  return aa.some(x=>bb.includes(x));
}
function reconcileRecentSeeds(){
  let changed=false;
  for(const [id,t] of Object.entries(db.items)){
    if(!t?.recentSeedPending)continue;
    if((t.extraWatchlistBatch==='recent100-v37'||t.recentSeedBatch==='2021-plus-v34')&&!disposableImportedTitle(t))continue;
    if(Object.values(db.items).some(x=>x.id!==id&&!x.recentSeedPending&&recentSeedMatches(t,x))){delete db.items[id];changed=true}
  }
  return changed;
}
const EXTRA_WATCHLIST_PICKS=[["tv","Pluribus","2025"],["tv","Alien: Earth","2025"],["tv","Murderbot","2025"],["tv","Andor","2022"],["tv","Station Eleven","2021"],["tv","Outer Range","2022"],["tv","The Devil's Hour","2022"],["tv","Archive 81","2022"],["tv","Bodies","2023"],["tv","1899","2022"],["tv","The Lazarus Project","2022"],["tv","Constellation","2024"],["tv","The Silent Sea","2021"],["tv","Squid Game","2021"],["tv","All of Us Are Dead","2022"],["tv","Parasyte: The Grey","2024"],["tv","Gyeongseong Creature","2023"],["tv","Moving","2023"],["tv","A Shop for Killers","2024"],["tv","Black Knight","2023"],["tv","The 8 Show","2024"],["tv","The Night Agent","2023"],["tv","The Diplomat","2023"],["tv","Slow Horses","2022"],["tv","The Day of the Jackal","2024"],["tv","The Agency","2024"],["tv","The Terminal List","2022"],["tv","Reacher","2022"],["tv","Hijack","2023"],["tv","The Patient","2022"],["tv","Presumed Innocent","2024"],["tv","Black Bird","2022"],["tv","The Chestnut Man","2021"],["tv","The Fall of the House of Usher","2023"],["tv","Midnight Mass","2021"],["tv","The Watcher","2022"],["tv","Dune: Prophecy","2024"],["tv","The Penguin","2024"],["tv","The Gentlemen","2024"],["tv","The Tourist","2022"],["tv","The Crowded Room","2023"],["tv","Shining Girls","2022"],["tv","The Resort","2022"],["tv","Farzi","2023"],["tv","Kohrra","2023"],["tv","Kaala Paani","2023"],["tv","The Railway Men","2023"],["tv","The Freelancer","2023"],["tv","The Sandman","2022"],["tv","The Wheel of Time","2021"],["movie","Oppenheimer","2023"],["movie","Everything Everywhere All at Once","2022"],["movie","The Tomorrow War","2021"],["movie","The Adam Project","2022"],["movie","Free Guy","2021"],["movie","Finch","2021"],["movie","Oxygen","2021"],["movie","Stowaway","2021"],["movie","Reminiscence","2021"],["movie","Space Sweepers","2021"],["movie","The Wandering Earth II","2023"],["movie","The Moon","2023"],["movie","JUNG_E","2023"],["movie","Nope","2022"],["movie","No One Will Save You","2023"],["movie","A Quiet Place: Day One","2024"],["movie","The Substance","2024"],["movie","The Menu","2022"],["movie","Glass Onion: A Knives Out Mystery","2022"],["movie","Wake Up Dead Man: A Knives Out Mystery","2025"],["movie","The Batman","2022"],["movie","The Killer","2023"],["movie","The Gray Man","2022"],["movie","Guy Ritchie's The Covenant","2023"],["movie","Prey","2022"],["movie","Predator: Badlands","2025"],["movie","Kingdom of the Planet of the Apes","2024"],["movie","Godzilla Minus One","2023"],["movie","Furiosa: A Mad Max Saga","2024"],["movie","The Hunger Games: The Ballad of Songbirds & Snakes","2023"],["movie","Leave the World Behind","2023"],["movie","Knock at the Cabin","2023"],["movie","Civil War","2024"],["movie","Rebel Ridge","2024"],["movie","Carry-On","2024"],["movie","Mission: Impossible - The Final Reckoning","2025"],["movie","John Wick: Chapter 4","2023"],["movie","Sinners","2025"],["movie","Weapons","2025"],["movie","The Running Man","2025"],["movie","The Long Walk","2025"],["movie","Bugonia","2025"],["movie","Blink Twice","2024"],["movie","The Pale Blue Eye","2022"],["movie","Drishyam 2","2022"],["movie","Maharaja","2024"],["movie","Jawan","2023"],["movie","Article 370","2024"],["movie","Kalki 2898 AD","2024"],["movie","Jaane Jaan","2023"]];
let extraHydrationBusy=false,extraMetadataDirty=false;const extraLookupAttempts=new Set(),extraLookupJobs=new Map();
function extraWatchlistId(p){
  // Deterministic ID, independent of device. Catalogue IDs are looked up, never guessed.
  const slug=p[1].toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  return 'watchpick-'+p[0]+'-'+p[2]+'-'+slug;
}
const EXTRA_IMPORT_ID='settings-watchlist-import-recent100';
function pristineExtraSeed(t){return disposableImportedTitle(t)}
function lookupName(s){return String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'').trim()}
function lookupExact(t,candidates,nameKeys,dateKey){
  const target=lookupName(t.title),year=String(t.year||'');
  const matches=candidates.filter(c=>nameKeys.some(k=>lookupName(c[k])===target)&&String(c[dateKey]||'').slice(0,4)===year);const unique=[...new Map(matches.map(c=>[String(c.id),c])).values()];return unique.length===1?unique[0]:null;
}
async function fetchExtraCatalogue(t){
  // Abort stalled API requests without blocking the remaining watchlist.
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
  try{
    if(t.type==='tv'){
      const response=await getJSON('https://api.tvmaze.com/search/shows?q='+encodeURIComponent(t.title),{signal:ctl.signal});
      const exact=lookupExact(t,(Array.isArray(response)?response:[]).map(x=>x.show).filter(Boolean),['name'],'premiered');
      if(!exact)return null;
      const full=await getJSON('https://api.tvmaze.com/shows/'+encodeURIComponent(exact.id)+'?embed=episodes',{signal:ctl.signal});
      const list=full?._embedded?.episodes;
      if(!Array.isArray(list)||Number(full.id)!==Number(exact.id))return null;
      return {kind:'tv',data:full,episodes:list};
    }
    if(!movieCredential())return null;
    const response=await movieSearch(t.title,1,ctl.signal);
    const exact=lookupExact(t,response.results||[],['title','original_title'],'release_date');
    if(!exact)return null;
    let detail=null;
    const k=movieCredential(),url='https://api.themoviedb.org/3/movie/'+encodeURIComponent(exact.id);
    try{detail=k.length>40?await getJSON(url,{headers:{Authorization:'Bearer '+k},signal:ctl.signal}):await getJSON(url+'?api_key='+encodeURIComponent(k),{signal:ctl.signal})}catch{}
    return {kind:'movie',data:exact,detail};
  }finally{clearTimeout(timer)}
}
async function attachExtraCatalogue(id,result){
  const current=db.items[id];if(!current?.catalogueLookup||current.trashedAt||!result||result.kind!==current.type)return false;
  const data=result.data,canonical=(current.type==='tv'?'maze-':'tmdb-movie-')+data.id;
  // If a catalogue record already exists, leave it and the user's edits untouched.
  const other=Object.values(db.items).find(x=>x.id!==id&&x.type===current.type&&(x.id===canonical||x.source===(current.type==='tv'?'maze':'tmdb')&&String(x.externalId)===String(data.id)||recentSeedMatches(current,x)));
  if(other||db.deleted[canonical]){
    if(!current.movieWatched&&!episodes(current).some(e=>e.watched)&&!current.notes&&!current.rating&&!current.pinned&&!collectionIds(current).length){
      if(!await deleteLocalRecord(id,current))return false;
      extraMetadataDirty=true;return true;
    }
    return false;
  }
  const t=copyTitle(id),meta=current.type==='tv'?mazeResult(data):movieResult(data);if(!safeUrl(meta.poster))return false;
  Object.assign(t,{source:meta.source,externalId:meta.externalId,sourceUrl:meta.sourceUrl,poster:meta.poster||t.poster||'',aliases:[...new Set([...(t.aliases||[]),...(meta.aliases||[])])]});
  if(t.type==='tv'){
    // Manual episode IDs are not equivalent to provider IDs. Preserve any existing viewing data.
    if(episodes(t).some(e=>e.watched))return false;
    applyCatalogue(t,data,result.episodes,null,false);
  }else{
    const d=result.detail||{};
    t.runtime=d.runtime||t.runtime||0;t.releaseDate=d.release_date||meta.releaseDate||'';
    if(Array.isArray(d.genres))t.genres=d.genres.map(g=>g.name);
    t.overview=d.overview||t.overview||'';
  }
  delete t.catalogueLookup;t.updatedAt=now();
  if(!await recordUpdate(t,true))return false;
  extraMetadataDirty=true;return true;
}
async function hydrateOneExtra(id,force=false){
  if(extraLookupJobs.has(id))return extraLookupJobs.get(id);
  const t=db.items[id];if(!t?.catalogueLookup||t.trashedAt||navigator.onLine===false||t.type==='movie'&&!movieCredential())return false;
  if(!force&&extraLookupAttempts.has(id))return false;
  extraLookupAttempts.add(id);
  const job=(async()=>{try{const result=await fetchExtraCatalogue(t);return result&&await verifyCataloguePoster((result.kind==='tv'?mazeResult(result.data):movieResult(result.data)).poster)?attachExtraCatalogue(id,result):false}catch{return false}finally{extraLookupJobs.delete(id)}})();
  extraLookupJobs.set(id,job);return job;
}
async function hydrateExtraWatchlist(){
  if(extraHydrationBusy||navigator.onLine===false||document.visibilityState==='hidden')return;
  const ids=all().filter(t=>t.catalogueLookup&&!t.recentSeedPending&&!extraLookupAttempts.has(t.id)&&(t.type==='tv'||movieCredential())).map(t=>t.id);
  if(!ids.length)return;
  extraHydrationBusy=true;
  try{
    // Keep request rates modest. Persist each successful match, then sync in small groups.
    for(let i=0;i<ids.length;i++){
      if(navigator.onLine===false||document.visibilityState==='hidden')break;
      await hydrateOneExtra(ids[i]);
      if((i+1)%5===0){if(extraMetadataDirty){extraMetadataDirty=false;scheduleSync(500)}if(view==='library'&&!query.trim()&&!$('modal').open)renderLibrary()}
      await new Promise(r=>setTimeout(r,350));
    }
  }finally{extraHydrationBusy=false;if(extraMetadataDirty){extraMetadataDirty=false;scheduleSync(0)}if(view==='library'&&!query.trim()&&!$('modal').open)renderLibrary()}
}
function retryExtraWatchlist(){
  extraLookupAttempts.clear();hydrateExtraWatchlist();notify('Retrying unmatched catalogue details');
}
function extraWatchlistStatus(){
  const pending=all().filter(t=>t.catalogueLookup&&t.extraWatchlistBatch==='recent100-v37').length;
  if(!pending)return '';
  return '<div class="notice extra-lookup-status"><span>'+pending+' imported title'+(pending===1?'':'s')+' awaiting catalogue details. Saved titles remain in your Watchlist.</span> <button class="ghost" onclick="retryExtraWatchlist()">Refresh catalogue details</button></div>';
}
const CATALOGUE_REPAIR_ID='settings-watchlist-catalogue-v39';
const REPAIR_PICKS=[...EXTRA_WATCHLIST_PICKS,...WATCHLIST_PICKS.map(p=>p.slice(0,3))];
let repairBusy=false,repairRan=false,repairStatus='',repairPaused=false,repairNeedsKey=false;
function disposableImportedTitle(t){
  return !!t&&['tv','movie'].includes(t.type)&&
    (t.extraWatchlistBatch==='recent100-v37'||t.recentSeedBatch==='2021-plus-v34')&&
    (t.source==='manual'||!safeUrl(t.poster))&&!t.trashedAt&&
    (!t.status||t.status==='watchlist')&&!t.movieWatched&&!episodes(t).some(e=>e.watched)&&
    !t.notes&&!t.rating&&!t.pinned&&!collectionIds(t).length;
}
function repairRecordValid(t,id){
  return !!t&&t.id===id&&t.type==='watchlist-catalogue-repair'&&t.title==='Catalogue-only watchlist import'&&t.batch==='catalogue-v39'&&
    Array.isArray(t.targets)&&t.targets.length<=120&&new Set(t.targets).size===t.targets.length&&t.targets.every(i=>Number.isInteger(i)&&i>=0&&i<REPAIR_PICKS.length)&&
    t.cleaned&&typeof t.cleaned==='object'&&!Array.isArray(t.cleaned)&&Object.keys(t.cleaned).length<=120&&Object.entries(t.cleaned).every(([key,at])=>/^[a-zA-Z0-9_-]+$/.test(key)&&typeof at==='string')&&
    t.outcomes&&typeof t.outcomes==='object'&&!Array.isArray(t.outcomes)&&Object.entries(t.outcomes).every(([key,v])=>t.targets.includes(Number(key))&&['added','existing','removed','unavailable'].includes(v))&&typeof t.updatedAt==='string';
}
function currentRepair(){
  const t=db.items[CATALOGUE_REPAIR_ID];return repairRecordValid(t,CATALOGUE_REPAIR_ID)?t:null;
}
function sameRepairPick(t,p){
  return t?.type===p[0]&&(!t.year||String(t.year)===p[2])&&[t.title,...(Array.isArray(t.aliases)?t.aliases:[])].some(v=>lookupName(v)===lookupName(p[1]));
}
function repairLegacyIds(p,i){
  if(i<EXTRA_WATCHLIST_PICKS.length)return [extraWatchlistId(p)];
  return [recentSeedId(WATCHLIST_PICKS[i-EXTRA_WATCHLIST_PICKS.length])];
}
function updateRepairPanel(){
  const el=$('catalogueImportStatus');if(el)el.outerHTML=repairPanelHTML();
}
function repairPanelHTML(){
  const r=currentRepair(),blank=Object.values(db.items).filter(disposableImportedTitle).length;
  const done=r?Object.values(r.outcomes):[],added=done.filter(x=>x==='added').length,existing=done.filter(x=>x==='existing').length,unavailable=done.filter(x=>x==='unavailable').length,removed=done.filter(x=>x==='removed').length;
  const remaining=r?r.targets.length-done.length:100;
  let message=r?added+' added through catalogue search · '+existing+' already saved · '+removed+' previously removed · '+unavailable+' without a verified match/poster · '+remaining+' pending.':'Waiting for Firebase to check your existing library before importing catalogue results.';
  if(blank)message+=' '+blank+' old blank import cards are awaiting safe removal.';
  if(!movieCredential())message+=' Movie import requires your TMDB key.';
  if(repairStatus)message+=' '+repairStatus;
  const canRetry=!repairBusy&&(!r||remaining>0||unavailable>0);
  return '<div class="panel extra-import-panel" id="catalogueImportStatus" role="status"><div class="split"><div><strong>'+esc(repairBusy?'Importing real catalogue results':r&&remaining===0?'Catalogue import finished':'Catalogue-only watchlist import')+'</strong><p class="muted">'+esc(message)+'</p></div>'+(canRetry?'<button class="ghost" onclick="retryCatalogueRepair()">Retry catalogue import</button>':'')+'</div></div>';
}
async function prepareCatalogueRepair(){
  const fs=cloud.fs,col=SHARED_COLLECTION,ref=fs.doc(cloud.f,col,CATALOGUE_REPAIR_ID);
  // Only records from the two earlier auto-import batches are eligible for cleanup.
  const candidates=Object.values(db.items).filter(disposableImportedTitle).slice(0,120).map(t=>({id:t.id,version:t.updatedAt}));
  const out=await fs.runTransaction(cloud.f,async tx=>{
    const state=await tx.get(ref);
    if(state.exists()){
      const raw=state.data();if(!repairRecordValid(raw.item,CATALOGUE_REPAIR_ID))throw Error('Invalid catalogue import status');
      return {marker:raw.item,deleted:[]};
    }
    const reads=await Promise.all(candidates.map(async c=>({c,ref:fs.doc(cloud.f,col,c.id),snap:await tx.get(fs.doc(cloud.f,col,c.id))})));
    const cleaned={},deleted=[];
    for(const x of reads){
      const local=db.items[x.c.id],remote=x.snap.exists()?x.snap.data():null;
      if(!disposableImportedTitle(local)||local.updatedAt!==x.c.version)continue;
      if(remote&&(remote.deletedAt||!disposableImportedTitle(remote.item)||remote.item.updatedAt!==local.updatedAt))continue;
      const at=now();cleaned[x.c.id]=at;deleted.push({id:x.c.id,at});tx.set(x.ref,{item:null,deletedAt:at});
    }
    const targets=[];
    REPAIR_PICKS.forEach((p,i)=>{
      const ids=repairLegacyIds(p,i),wasCleaned=ids.some(id=>cleaned[id])||Object.entries(cleaned).some(([id])=>sameRepairPick(db.items[id],p));
      if(i>=EXTRA_WATCHLIST_PICKS.length&&!wasCleaned)return;
      if(ids.some(id=>db.deleted[id]&&!cleaned[id]))return;
      targets.push(i);
    });
    const marker={id:CATALOGUE_REPAIR_ID,type:'watchlist-catalogue-repair',title:'Catalogue-only watchlist import',batch:'catalogue-v39',targets,cleaned,outcomes:{},updatedAt:now()};
    tx.set(ref,{item:marker,deletedAt:null});return {marker,deleted};
  });
  const saved=await mutateLibrary(()=>{
    for(const {id,at} of out.deleted)if(disposableImportedTitle(db.items[id]))mergeRecord(id,null,at);
    mergeRecord(CATALOGUE_REPAIR_ID,out.marker,null);
  });
  if(!saved.ok)throw Error(saved.error);
  return currentRepair();
}
function verifyCataloguePoster(url){
  const value=safeUrl(url);if(!value)return Promise.resolve(false);
  return new Promise(resolve=>{
    const image=new Image();let finished=false;
    const finish=ok=>{if(finished)return;finished=true;clearTimeout(timer);image.onload=image.onerror=null;resolve(ok)};
    const timer=setTimeout(()=>finish(false),10000);
    image.onload=()=>finish(image.naturalWidth>0&&image.naturalHeight>0);
    image.onerror=()=>finish(false);image.src=value;
  });
}
async function searchCataloguePick(p){
  const result=await fetchExtraCatalogue({type:p[0],title:p[1],year:p[2]});
  if(!result)return null;
  const t=p[0]==='tv'?mazeResult(result.data):movieResult(result.data);
  if(!sameRepairPick(t,p)||Number(t.year)<=2020||!t.externalId||!safeUrl(t.poster))return null;
  if(!await verifyCataloguePoster(t.poster))throw Error('Poster could not load');
  Object.assign(t,{seasons:{},addedAt:now(),updatedAt:now(),status:'watchlist',rating:'',notes:'',catalogueImportBatch:'catalogue-v39'});
  if(t.type==='tv'){
    if(!Array.isArray(result.episodes)||!result.episodes.length)return null;
    applyCatalogue(t,result.data,result.episodes,null,false);
  }else if(result.detail){
    const d=result.detail;t.runtime=d.runtime||0;t.releaseDate=d.release_date||t.releaseDate||'';t.genres=(d.genres||[]).map(x=>x.name);t.overview=d.overview||'';
  }
  return t;
}
function savedRepairMatch(p,r){
  return Object.values(db.items).find(t=>sameRepairPick(t,p)&&!disposableImportedTitle(t));
}
async function commitRepairOutcome(index,candidate,unavailable=false){
  const fs=cloud.fs,col=SHARED_COLLECTION,ref=fs.doc(cloud.f,col,CATALOGUE_REPAIR_ID),p=REPAIR_PICKS[index];
  const outcome=await fs.runTransaction(cloud.f,async tx=>{
    const snap=await tx.get(ref),r=snap.data()?.item;
    if(!repairRecordValid(r,CATALOGUE_REPAIR_ID)||!r.targets.includes(index))throw Error('Import plan changed');
    if(r.outcomes[index]&&r.outcomes[index]!=='unavailable')return {marker:r};
    const existing=savedRepairMatch(p,r);
    let state=existing?(existing.trashedAt?'removed':'existing'):unavailable?'unavailable':'removed',saved=null;
    let candidateRef=null,remote=null;
    if(candidate&&!existing){candidateRef=fs.doc(cloud.f,col,candidate.id);const found=await tx.get(candidateRef);remote=found.exists()?found.data():null;}
    if(candidate&&!existing){
      const local=db.items[candidate.id],tomb=db.deleted[candidate.id];
      // Allow replacing a tombstone made by this cleanup, never a user's deletion.
      const allowedLocal=!tomb||r.cleaned[candidate.id]===tomb;
      const allowedRemote=!remote||remote.item==null&&remote.deletedAt&&r.cleaned[candidate.id]===remote.deletedAt;
      if(local&&!disposableImportedTitle(local)){state=local.trashedAt?'removed':'existing';saved=remote;}
      else if(allowedLocal&&allowedRemote){
        const deletion=remote?.deletedAt||tomb||'';const stamp=now(),updatedAt=deletion&&stamp<=deletion?new Date(Date.parse(deletion)+1).toISOString():stamp;const item={...candidate,updatedAt};saved={item,deletedAt:null};tx.set(candidateRef,saved);state='added';
      }else if(remote?.item){state=remote.item.trashedAt?'removed':'existing';saved=remote}
    }
    const marker={...r,outcomes:{...r.outcomes,[index]:state},updatedAt:now()};
    tx.set(ref,{item:marker,deletedAt:null});return {marker,saved};
  });
  const saved=await mutateLibrary(()=>{
    if(outcome.saved?.item)mergeRecord(outcome.saved.item.id,outcome.saved.item,outcome.saved.deletedAt);
    if(!db.items[CATALOGUE_REPAIR_ID]||db.items[CATALOGUE_REPAIR_ID].updatedAt<=outcome.marker.updatedAt)db.items[CATALOGUE_REPAIR_ID]=outcome.marker;
  });if(!saved.ok)throw Error(saved.error);
}
async function runCatalogueRepair(){return false}
function retryCatalogueRepair(){notify('Use Search to add new titles.')}
function suggestedPanelHTML(){
  const remaining=WATCHLIST_PICKS.map((p,i)=>({p,i})).filter(({p})=>!suggestedExisting(p)&&!db.deleted[recentSeedId(p)]&&!cloudRows.has(recentSeedId(p)));
  if(!remaining.length)return '';
  const groups=['tv','movie'].map(kind=>{
    const picks=remaining.filter(({p})=>p[0]===kind);
    if(!picks.length)return '';
    return '<section><h3>'+(kind==='tv'?'TV Shows':'Movies')+'</h3><div class="suggested-watchlist-grid">'+picks.map(({p,i})=>'<label class="suggested-pick"><input type="checkbox" data-index="'+i+'" checked><span><strong>'+esc(p[1])+' ('+esc(p[2])+')</strong><small>'+esc(p[3])+'</small></span></label>').join('')+'</div></section>'
  }).join('');
  return '<div class="panel" id="suggestedWatchlist"><h2>Suggested watchlist</h2><p class="muted">New suggestions not already in your library. Select titles to add as unwatched.</p><div class="suggested-watchlist-columns">'+groups+'</div><div class="row"><button class="primary" id="suggestedAdd" onclick="addSuggestedWatchlist(this)">Add selected to Watchlist</button><button class="ghost" onclick="go(\'library\');selectLibraryFilter(\'Watchlist\')">Open Watchlist</button></div><p id="suggestedStatus" class="notice" role="status" aria-live="polite"></p></div>';
}
async function resolveSuggestedTitle(p){const t=await searchCataloguePick(p);if(!t)throw Error('No exact catalogue match with a poster');return t}
async function addSuggestedWatchlist(button){
  if(suggestedImportBusy)return;
  const panel=$('suggestedWatchlist'),status=$('suggestedStatus');
  const selected=[...panel.querySelectorAll('input:checked:not(:disabled)')].map(x=>WATCHLIST_PICKS[Number(x.dataset.index)]).filter(Boolean);
  if(!selected.length){status.textContent='Select at least one new title.';return}
  if(!cloud||navigator.onLine===false){status.textContent='Firebase is not connected yet. Try again once online.';return}
  suggestedImportBusy=true;button.disabled=true;
  let added=0,skipped=0,failed=[];
  const say=s=>{if($('suggestedStatus')===status)status.textContent=s};
  try{
    say('Checking your online library before adding titles…');
    await queueStorageTask(async()=>{const rows=await cloud.rest.list();if(endingDeviceSession)throw Error('Session ended');serverGeneration++;installCloudRows(rows);hasServerSnapshot=true});
    for(const [i,p] of selected.entries()){
      say('Checking '+(i+1)+' of '+selected.length+': '+p[1]+'…');
      if(suggestedExisting(p)){skipped++;continue}
      try{
        const t=await resolveSuggestedTitle(p);
        if(suggestedExisting(p)||db.items[t.id]||db.deleted[t.id]){skipped++;continue}
        if(await recordUpdate(t,true))added++;else failed.push(p[1]+': cloud save failed');
      }catch(e){failed.push(p[1]+': '+(e.message||'unavailable'))}
      await new Promise(r=>setTimeout(r,250));
    }
    scheduleSync(0);
    const msg=added+' added online · '+skipped+' already saved or previously removed · '+failed.length+' not added.';
    if($('suggestedWatchlist')===panel){
      panel.outerHTML=suggestedPanelHTML();
      const out=$('suggestedStatus');if(out)out.textContent=msg+(failed.length?' '+failed.join('; '):'');
    }
    notify(msg);
  }catch(e){say('Could not check your online library. No unsafe overwrite attempted. '+(e.message||''))}
  finally{suggestedImportBusy=false;button.disabled=false}
}
function renderRecommendations(){
  if(!hasServerSnapshot){renderWatchLoading();return}
  $('main').innerHTML=renderPageHeader('','Recommendations','')+'<div class="panel"><h3>Based on your library</h3><p class="muted">Uses saved genres and recommendations from TMDB when available.</p><button class="primary" onclick="fetchRecommendations()">Find recommendations</button></div><div id="recommendResults"></div>';
  $('main').insertAdjacentHTML('afterbegin',suggestedPanelHTML());
  if(englishCount()<ENGLISH100_TARGET)$('main').insertAdjacentHTML('afterbegin',englishPanelHTML());
  if(movieImportCount()<MOVIE100_TARGET)$('main').insertAdjacentHTML('afterbegin',movieImportPanelHTML());
  const known=all().filter(t=>!info(t).started),g=computeViewingStats(viewingEvents()).genres,rank=t=>(t.genres||[]).reduce((n,x)=>n+(g[x]||0),0);
  $('recommendResults').innerHTML=known.length?'<h3>From your watchlist</h3><div class="up-title-grid compact">'+known.sort((a,b)=>rank(b)-rank(a)).slice(0,12).map(t=>titleCard(t)).join('')+'</div>':'<p class="muted">Save titles and viewing progress to build your recommendations.</p>';
}
async function fetchRecommendations(){
  const root=$('recommendResults'),seq=++recSeq;if(!root)return;
  if(!movieCredential()){notify('Enable TMDB in Settings for online recommendations');return}
  root.textContent='Finding recommendations…';
  try{
    const seeds=all().filter(t=>info(t).started).sort((a,b)=>(Number(b.rating)||0)-(Number(a.rating)||0)).slice(0,5);
    const ids=await Promise.allSettled(seeds.map(async t=>{if(t.source==='tmdb'&&t.type==='movie')return ['movie',t.externalId];if(t.source==='maze'){const d=await getJSON('https://api.tvmaze.com/shows/'+encodeURIComponent(t.externalId));if(d.externals?.imdb){const f=await tget('/find/'+encodeURIComponent(d.externals.imdb)+'?external_source=imdb_id');if(f.tv_results?.[0])return ['tv',f.tv_results[0].id]}}return null}));
    const jobs=ids.filter(x=>x.status==='fulfilled'&&x.value).map(x=>{const [kind,id]=x.value;return tget('/'+kind+'/'+id+'/recommendations').then(d=>(d.results||[]).map(r=>({kind,r})))});
    if(!jobs.length)jobs.push(tget('/movie/popular').then(d=>(d.results||[]).map(r=>({kind:'movie',r}))));
    const res=await Promise.allSettled(jobs);if(seq!==recSeq||$('recommendResults')!==root)return;
    const unique=new Map();for(const j of res)if(j.status==='fulfilled')for(const x of j.value){const r=x.r,t=x.kind==='movie'?movieResult(r):{id:'tmdb-tv-'+r.id,title:r.name,type:'tv',year:r.first_air_date?.slice(0,4)||'',poster:r.poster_path?'https://image.tmdb.org/t/p/w342'+r.poster_path:''};if(!match(t))unique.set(t.id,t)}
    root.innerHTML='<div class="panel"><h3>Discover something new</h3>'+([...unique.values()].slice(0,35).map(t=>'<div class="searchresult">'+poster(t)+'<div class="grow"><strong>'+esc(t.title)+'</strong><div class="meta">'+esc(t.type)+' · '+esc(t.year)+'</div></div><button data-title="'+esc(t.title)+'" data-kind="'+esc(t.type)+'" onclick="searchRecommendation(this.dataset.title,this.dataset.kind)">Find & add</button></div>').join('')||'<p class="muted">No recommendations available.</p>')+'</div>';
  }catch{if($('recommendResults')===root)root.textContent='Recommendations unavailable. Try again later.'}
}
function searchRecommendation(title,kind){go('discover');searchKind=kind;$('catalogType').value=kind;$('catalogQuery').value=title;queueSearch(title,kind,true)}
function noteCategoryPath(id){const c=db.items[id];if(c?.type!=='note-category')return 'Uncategorized';const p=db.items[c.parentId];return p?.type==='note-category'&&p.id!==id?p.title+' / '+c.title:c.title}
function noteCategoryName(t){const id=noteCategoryId(t);return id?noteCategoryPath(id):'Uncategorized'}
function categoryParentOptions(selected='',exclude=''){return '<option value="">Top level</option>'+allNoteCategories().filter(c=>!validNoteCategory(c.parentId)&&c.id!==exclude).map(c=>'<option value="'+esc(c.id)+'" '+(selected===c.id?'selected':'')+'>'+esc(c.title)+'</option>').join('')}
function manageNoteCategories(){
  activeId=null;modal('Manage categories','<form id="categoryForm"><div class="field"><label for="categoryName">New category</label><input id="categoryName" maxlength="80" required></div><div class="field"><label for="categoryParent">Parent category (optional)</label><select id="categoryParent">'+categoryParentOptions()+'</select></div><button class="primary">Add category</button></form><div class="np-manage-list">'+allNoteCategories().map(c=>'<div class="np-manage-row"><div class="grow"><strong>'+esc(noteCategoryPath(c.id))+'</strong></div><button data-id="'+esc(c.id)+'" onclick="renameNoteCategory(this.dataset.id)">Edit</button><button class="danger ghost" data-id="'+esc(c.id)+'" onclick="deleteNoteCategory(this.dataset.id)">Delete</button></div>').join('')+'</div><p class="notice">Deleting categories does not delete notes.</p>');
  $('categoryForm').onsubmit=e=>{e.preventDefault();saveNoteCategory(null,$('categoryName').value,$('categoryParent').value)};
}
function renameNoteCategory(id){
  const c=db.items[id];if(!validNoteCategory(id))return;
  modal('Edit category','<form id="categoryForm"><div class="field"><label for="categoryName">Name</label><input id="categoryName" maxlength="80" value="'+esc(c.title)+'" required></div><div class="field"><label for="categoryParent">Parent category</label><select id="categoryParent">'+categoryParentOptions(c.parentId,id)+'</select></div><button class="primary">Save</button><button type="button" onclick="manageNoteCategories()">Cancel</button></form>');
  $('categoryForm').onsubmit=e=>{e.preventDefault();if(db.items[id]?.updatedAt!==c.updatedAt)return notify('Category changed on another device');saveNoteCategory(id,$('categoryName').value,$('categoryParent').value)};
}
async function saveNoteCategory(id,value,parentId=''){
  const title=String(value||'').trim(),p=db.items[parentId];if(!title||title.length>80||['all notes','uncategorized'].includes(title.toLowerCase()))return notify('Choose a valid category name');
  if(parentId&&(!p||p.type!=='note-category'||validNoteCategory(p.parentId)||parentId===id||allNoteCategories().some(c=>c.parentId===id)))return notify('Choose a top-level parent without creating a deeper nesting');
  if(allNoteCategories().some(c=>c.id!==id&&(c.parentId||'')===parentId&&c.title.toLowerCase()===title.toLowerCase()))return notify('Category name already exists here');
  const previous=id?db.items[id]:null;if(id&&!validNoteCategory(id))return;
  if(await recordUpdate({...previous,id:id||'note-category-'+uid(),type:'note-category',title,parentId,addedAt:previous?.addedAt||now()},true)){renderNoteList();manageNoteCategories();notify('Category saved')}
}
function noteColor(t){return ['slate','green','blue','purple','amber','rose'].includes(t?.color)?t.color:'slate'}
// Category-wide deletion: use the same recoverable trash model as individual notes.
function categoryNotesToDelete(categoryId){
  if(categoryId==='all'||typeof categoryId!=='string'||(categoryId!==''&&!validNoteCategory(categoryId)))return [];
  return allNotes().filter(t=>noteCategoryId(t)===categoryId);
}
async function trashCategoryNotes(categoryId){
  if(view!=='notepad'||categoryId!==noteCategoryFilter||$('modal').open)return false;
  const notes=categoryNotesToDelete(categoryId);
  if(!notes.length){notify('No notes to delete in this category');return false}
  const count=notes.length;
  const saved=await mutateLibrary(draft=>{
    const current=categoryNotesToDelete(categoryId);
    if(current.length!==notes.length||notes.some(t=>draft.items[t.id]!==t))throw Error('The category contents changed. Refresh and try again.');
    for(const t of notes){delete draft.items[t.id];delete draft.deleted[t.id]}
  });
  if(!saved.ok)return false;
  scheduleSync(0);renderNoteList();
  notify(count.toLocaleString()+' '+(count===1?'note':'notes')+' deleted online');
  return true;
}

// Stable imported-batch folders; rename/move of a part does not change membership.
const noteGroupExpansion=new Map(),noteGroupLimits=new Map(),NOTE_GROUP_PAGE=100;
const NP_FOLDER_ICON='<svg class="np-folder-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z"/><path d="M3 10h18"/></svg>';
const NP_FILE_ICON='<svg class="np-file-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h4"/><path d="m11 11-2 2 2 2m3-4 2 2-2 2"/></svg>';
const NP_CHEVRON='<svg class="np-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>';
function noteGroupIsOpen(id){return noteGroupExpansion.has(id)?noteGroupExpansion.get(id):!!noteQuery.trim()}
function toggleNoteGroup(id){
  const expanded=!noteGroupIsOpen(id);noteGroupExpansion.set(id,expanded);
  if(!expanded)noteGroupLimits.delete(id);
  renderNoteList();$('np-toggle-'+id)?.focus();
}
function showMoreNoteGroup(id){
  noteGroupLimits.set(id,(noteGroupLimits.get(id)||NOTE_GROUP_PAGE)+NOTE_GROUP_PAGE);
  renderNoteList();($('np-more-'+id)||$('np-toggle-'+id))?.focus();
}
function noteFileExplorerEntries(visible,everyNote){
  const members=new Map(),groups=new Map(),entries=[];
  for(const t of everyNote){const key=t.noteBatch?.id;if(typeof key!=='string'||!/^note-batch-[a-zA-Z0-9_-]+$/.test(key))continue;if(!members.has(key))members.set(key,[]);members.get(key).push(t)}
  for(const t of visible){
    const b=noteBatchInfo(t);
    if(!b){entries.push({type:'note',note:t});continue}
    if(!groups.has(b.id)){
      const entry={type:'batch',id:b.id,anchor:t,info:b,visible:[],members:members.get(b.id)||[]};
      groups.set(b.id,entry);entries.push(entry);
    }
    groups.get(b.id).visible.push(t);
  }
  return entries;
}
function notePartLabel(info){const w=Math.max(2,String(info.total).length);return 'Part '+String(info.index).padStart(w,'0')+' of '+String(info.total).padStart(w,'0')}
function renderNoteFileRow(t,inGroup=false){
  const b=noteBatchInfo(t),part=b?notePartLabel(b):'',name=inGroup&&b&&t.title===b.name+' — '+part?part:t.title||'Untitled note',meta=[];
  if(inGroup&&b&&name!==part)meta.push(part);
  meta.push(Number.isSafeInteger(t.textLength)?t.textLength.toLocaleString()+' characters':'Contents on demand');
  if(noteCategoryFilter==='all')meta.push(noteCategoryName(t));
  if(t.archived)meta.push('Archived');
  if(t.pinned)meta.push('Pinned');
  if(!inGroup)meta.push('Edited '+dateText(t.updatedAt));
  const id=esc(t.id);
  return '<div class="np-file-row'+(!inGroup?' np-single-file':'')+'"><button class="np-file-open" type="button" title="'+esc(t.title||name)+'" data-id="'+id+'" onclick="editNote(this.dataset.id)">'+NP_FILE_ICON+'<span class="np-file-text"><span class="np-file-name">'+esc(name)+'</span><span class="np-file-meta">'+esc(meta.join(' · '))+'</span></span></button><div class="np-file-actions"><button type="button" class="danger ghost" data-id="'+id+'" onclick="deleteNoteCard(this.dataset.id)">Delete</button><button type="button" class="ghost" data-id="'+id+'" onclick="copyNoteText(this.dataset.id)">Copy</button></div></div>';
}
function renderNoteGroup(entry){
  const {id,anchor,info,members,visible}=entry,expanded=noteGroupIsOpen(id),batch=collectNoteBatch(anchor.id,false,members);
  const totalChars=members.every(t=>Number.isSafeInteger(t.textLength))?members.reduce((sum,t)=>sum+t.textLength,0):info.originalLength,available=batch.available??members.length;
  const detail=available.toLocaleString()+' / '+info.total.toLocaleString()+' parts · '+totalChars.toLocaleString()+' characters'+(visible.length!==members.length?' · '+visible.length.toLocaleString()+' shown':'')+(batch.state==='conflict'?' · Conflicting parts':!batch.ok?' · Incomplete':'');
  const anchorId=esc(anchor.id),disabled=batch.ok?'':' disabled';
  let html='<section class="np-file-group"><div class="np-group-head"><button id="np-toggle-'+esc(id)+'" type="button" class="np-group-toggle" data-batch="'+esc(id)+'" aria-expanded="'+expanded+'" onclick="toggleNoteGroup(this.dataset.batch)">'+NP_CHEVRON+NP_FOLDER_ICON+'<span class="np-file-text"><span class="np-file-name">'+esc(info.name)+'</span><span class="np-file-meta">'+esc(detail)+'</span></span></button>';
  if(info.total>1)html+='<button type="button" class="primary np-copy-all" aria-live="polite" data-id="'+anchorId+'" onclick="copyNoteBatch(this.dataset.id,this)"'+disabled+'>Copy all</button>';
  html+='</div>';
  if(expanded){
    const sorted=visible.slice().sort((a,b)=>noteBatchInfo(a).index-noteBatchInfo(b).index||a.id.localeCompare(b.id)),limit=noteGroupLimits.get(id)||NOTE_GROUP_PAGE;
    html+='<div class="np-group-body">'+sorted.slice(0,limit).map(t=>renderNoteFileRow(t,true)).join('');
    if(sorted.length>limit)html+='<button id="np-more-'+esc(id)+'" class="ghost np-group-more" data-batch="'+esc(id)+'" onclick="showMoreNoteGroup(this.dataset.batch)">Show '+Math.min(NOTE_GROUP_PAGE,sorted.length-limit)+' more parts ('+Math.min(limit,sorted.length)+' / '+sorted.length+' shown)</button>';
    html+='<div class="np-group-footer">';
    if(!batch.ok)html+='<div class="np-group-warning">'+esc(batch.error)+'</div>';
    if(visible.length!==members.length)html+='<div class="np-group-warning">Group actions include all remaining parts, even those hidden by filters or moved to another category.</div>';
    if(batch.ok&&totalChars>1000000)html+='<div class="np-group-warning">For large batches, Download file is recommended instead of copying everything to the clipboard.</div>';
    html+='<div class="np-group-actions">';
    if(info.total===1)html+='<button type="button" class="ghost" data-id="'+anchorId+'" onclick="copyNoteBatch(this.dataset.id)"'+disabled+'>Copy</button>';
    html+='<button type="button" class="ghost" data-id="'+anchorId+'" onclick="downloadNoteBatch(this.dataset.id)"'+disabled+'>Download file</button><button type="button" class="danger ghost" data-id="'+anchorId+'" onclick="trashNoteGroup(this.dataset.id)"'+(batch.state==='conflict'?' disabled':'')+'>Delete group</button></div></div></div>';
  }
  return html+'</section>';
}
async function trashNoteGroup(anchorId){
  if(view!=='notepad'||$('modal').open)return false;
  const anchor=db.items[anchorId],info=noteBatchInfo(anchor);
  if(!info||anchor.type!=='note'||anchor.trashedAt)return false;
  const members=allNotes().filter(t=>t.noteBatch?.id===info.id),batch=collectNoteBatch(anchorId,false,members);
  if(!members.length||batch.state==='conflict'){notify('The group has conflicting part information. Delete the affected notes individually.');return false}
  const count=members.length;
  const saved=await mutateLibrary(draft=>{
    const current=allNotes().filter(t=>t.noteBatch?.id===info.id);
    if(current.length!==members.length||members.some(t=>draft.items[t.id]!==t))throw Error('This group changed. Refresh and try again.');
    for(const t of members){delete draft.items[t.id];delete draft.deleted[t.id]}
  });
  if(!saved.ok)return false;
  noteGroupExpansion.delete(info.id);noteGroupLimits.delete(info.id);
  scheduleSync(0);renderNoteList();notify(count.toLocaleString()+' parts deleted online');return true;
}

function renderNoteList(){
  const root=$('noteList');if(!root)return;
  if(!$('noteShelf')){const toolbar=$('noteSearch').parentElement,sel=document.createElement('select');sel.id='noteShelf';sel.setAttribute('aria-label','Note archive filter');sel.innerHTML='<option value="active">Active notes</option><option value="archive">Archived notes</option><option value="pinned">Pinned notes</option>';sel.value=noteShelf;sel.onchange=()=>{noteShelf=sel.value;renderNoteList()};toolbar.appendChild(sel)}
  const everyNote=allNotes(),notes=everyNote.filter(t=>noteShelf==='archive'?!!t.archived:noteShelf==='pinned'?!!t.pinned&&!t.archived:!t.archived),cats=allNoteCategories().sort((a,b)=>noteCategoryPath(a.id).localeCompare(noteCategoryPath(b.id))),counts=new Map();
  for(const t of notes){const id=noteCategoryId(t);counts.set(id,(counts.get(id)||0)+1)}
  if(noteCategoryFilter!=='all'&&noteCategoryFilter!==''&&!validNoteCategory(noteCategoryFilter))noteCategoryFilter='all';
  const filters=[{id:'all',title:'All notes',count:notes.length},...cats.map(c=>({id:c.id,title:noteCategoryPath(c.id),count:counts.get(c.id)||0})),{id:'',title:'Uncategorized',count:counts.get('')||0}];
  $('noteCategories').innerHTML=filters.map(c=>'<button type="button" class="np-cat '+(noteCategoryFilter===c.id?'active':'')+'" data-id="'+esc(c.id)+'" onclick="selectNoteCategory(this.dataset.id)"><span class="np-cat-name">'+esc(c.title)+'</span><span class="np-count">'+c.count+'</span></button>').join('');
  const q=noteQuery.toLowerCase().trim(),current=filters.find(c=>c.id===noteCategoryFilter),visible=notes.filter(t=>(noteCategoryFilter==='all'||noteCategoryId(t)===noteCategoryFilter)&&(!q||[t.title,t.noteBatch?.name,t.noteBatch?.filename,noteCategoryName(t)].some(v=>String(v||'').toLowerCase().includes(q)))).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(noteSort==='title'?a.title.localeCompare(b.title):String(b[noteSort==='created'?'addedAt':'updatedAt']||'').localeCompare(String(a[noteSort==='created'?'addedAt':'updatedAt']||''))||a.title.localeCompare(b.title)));
  const deleteCount=categoryNotesToDelete(noteCategoryFilter).length;
  $('noteHeading').innerHTML='<div><h2>'+esc(current.title)+'</h2><div class="meta">'+visible.length+' notes</div></div><div class="row np-category-actions">'+(noteCategoryFilter!=='all'&&deleteCount?'<button type="button" class="danger ghost" data-category="'+esc(noteCategoryFilter)+'" onclick="trashCategoryNotes(this.dataset.category)" title="Permanently delete all notes in this category">Delete all notes ('+deleteCount.toLocaleString()+')</button>':'')+'</div>';
  root.innerHTML=visible.length?'<div class="np-file-list">'+noteFileExplorerEntries(visible,everyNote).map(entry=>entry.type==='batch'?renderNoteGroup(entry):renderNoteFileRow(entry.note)).join('')+'</div>':'<div class="empty"><h3>No matching notes</h3><button class="primary" onclick="editNote()">Create a note</button></div>';
}
function deleteNoteCard(id){
  if(view!=='notepad'||$('modal').open||db.items[id]?.type!=='note'||db.items[id].trashedAt)return false;
  return moveToTrash(id);
}
async function readNoteBody(meta,requestSignal){
 if(endingDeviceSession||!cloud||!hasServerSnapshot||navigator.onLine===false)throw Error('Connect to Firebase to open the note.');
 const text=await cloud.rest.body(meta,cloudRows.get(meta.id),requestSignal);
 if(endingDeviceSession||requestSignal?.aborted)throw Error('Session ended');
 return text;
}
async function copyRequestedText(loader){
 if(!navigator.clipboard)throw Error('Clipboard unavailable');
 if(typeof ClipboardItem==='function'&&navigator.clipboard.write){
  let count=0;
  const work=Promise.resolve().then(loader).then(text=>{if(endingDeviceSession)throw Error('Session ended');count=text.length;return new Blob([text],{type:'text/plain'})});
  try{await navigator.clipboard.write([new ClipboardItem({'text/plain':work})]);return count}
  catch(e){await work.catch(()=>{});throw e}
 }
 const text=await loader();if(endingDeviceSession)throw Error('Session ended');
 await navigator.clipboard.writeText(text);return text.length;
}
async function copyNoteText(id){
 const t=db.items[id];if(t?.type!=='note'||t.trashedAt)return false;
 try{const count=await copyRequestedText(()=>readNoteBody(t));notify('Copied '+count.toLocaleString()+' characters');return true}
 catch(e){if(!endingDeviceSession){notify('Could not copy: '+String(e.message||e)+'. Open the note to copy manually.');scheduleSync(0)}return false}
}
async function toggleEditorNoteFlag(key){
  if(!noteSession||!['pinned','archived'].includes(key)||!await flushNote(true))return;
  const id=noteSession.id,t=db.items[id];
  if(t?.type!=='note'||t.trashedAt)return;
  if(await recordUpdate({...t,[key]:!t[key]},true)){await closeModal();renderNoteList()}
}

async function toggleNoteFlag(id,key){const t=db.items[id];if(t?.type!=='note'||!['pinned','archived'].includes(key))return;if(await recordUpdate({...t,[key]:!t[key]},true))renderNoteList()}
// Bulk note import. All parts are ordinary notes with stable batch metadata.
const NOTE_PART_LIMIT=100000;
let bulkNoteSession=null;
function splitNoteText(text){
  const parts=[];
  for(let start=0;start<text.length;){
    let end=Math.min(start+NOTE_PART_LIMIT,text.length);
    if(end<text.length){
      const a=text.charCodeAt(end-1),b=text.charCodeAt(end);
      if((a>=0xD800&&a<=0xDBFF&&b>=0xDC00&&b<=0xDFFF)||(a===13&&b===10))end--;
    }
    parts.push(text.slice(start,end));start=end;
  }
  return parts;
}
function noteBatchInfo(t){
  const b=t?.noteBatch;
  if(!b||typeof b.id!=='string'||!/^note-batch-[a-zA-Z0-9_-]+$/.test(b.id)||!Number.isSafeInteger(b.index)||!Number.isSafeInteger(b.total)||b.total<1||b.total>10000||b.index<1||b.index>b.total||typeof b.name!=='string'||!b.name.trim()||b.name.length>160||typeof b.filename!=='string'||!b.filename||b.filename.length>200||!Number.isSafeInteger(b.originalLength)||b.originalLength<1||b.originalLength>b.total*NOTE_PART_LIMIT)return null;
  return b;
}
function cleanBulkFilename(name){
  const leaf=String(name||'').split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f<>:"|?*]/g,'_').replace(/[. ]+$/,'').trim();
  return (leaf||'Imported code.txt').slice(0,200);
}
async function saveNoteBatch(text,name,categoryId,filename){
  name=String(name||'').trim();
  if(typeof text!=='string'||!text.length)return {ok:false,error:'Paste text or choose a file first.'};
  if(!name||name.length>160)return {ok:false,error:'Enter a title of up to 160 characters.'};
  if(categoryId!==''&&!validNoteCategory(categoryId))return {ok:false,error:'That category is no longer available. Choose another category.'};
  const parts=splitNoteText(text);
  if(parts.length>10000)return {ok:false,error:'This file is too large for one batch.'};
  const batchId='note-batch-'+uid(),stamp=now(),width=Math.max(2,String(parts.length).length),file=cleanBulkFilename(filename||(/\.[a-z0-9]{1,12}$/i.test(name)?name:name+'.txt'));
  const rows=parts.map((part,i)=>{
    const index=i+1,id='note-'+batchId+'-'+String(index).padStart(width,'0');
    return {id,type:'note',title:name+' — Part '+String(index).padStart(width,'0')+' of '+String(parts.length).padStart(width,'0'),text:part,categoryId,color:'slate',addedAt:stamp,updatedAt:stamp,noteBatch:{id:batchId,index,total:parts.length,name,filename:file,originalLength:text.length}};
  });
  if(rows.some(t=>db.items[t.id]||db.deleted[t.id]||!validRecord(t,t.id)))return {ok:false,error:'Unable to create a unique batch. Please try again.'};
  const saved=await mutateLibrary(draft=>{
    if(categoryId!==''&&!validNoteCategory(categoryId))throw Error('That category is no longer available.');
    if(rows.some(t=>draft.items[t.id]||draft.deleted[t.id]))throw Error('Batch identifier conflict. Please retry.');
    for(const t of rows)draft.items[t.id]=t;
  });
  if(!saved.ok)return {ok:false,error:'Unable to confirm the entire batch. Your import text is still here. '+saved.error};
  scheduleSync(0);
  return {ok:true,batchId,firstId:rows[0].id,total:rows.length,characters:text.length};
}
// Inspect batch metadata without concatenating the code unless explicitly copying.
function collectNoteBatch(anchorId,combine=false,members=null){
  const anchor=db.items[anchorId],info=noteBatchInfo(anchor);
  if(anchor?.type!=='note'||anchor.trashedAt||!info)return {ok:false,state:'conflict',error:'This imported note is no longer available.'};
  const found=new Map();
  for(const t of members||allNotes()){
    if(t.type!=='note'||t.trashedAt||t.noteBatch?.id!==info.id)continue;
    const b=noteBatchInfo(t);
    if(!b||b.total!==info.total||b.name!==info.name||b.filename!==info.filename||b.originalLength!==info.originalLength||found.has(b.index)||(Number.isSafeInteger(t.textLength)&&(t.textLength<0||t.textLength>NOTE_PART_LIMIT)))return {ok:false,state:'conflict',info,error:'Conflicting part information. Combined export is unavailable.'};
    found.set(b.index,t);
  }
  const missing=[];
  for(let i=1;i<=info.total;i++)if(!found.has(i))missing.push(i);
  if(missing.length)return {ok:false,state:'missing',info,available:found.size,missing,error:'Some parts are missing. Check that all parts still exist in Firebase before combining.'};
  const rows=[...found.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]),result={ok:true,state:'complete',info,rows,available:rows.length,characters:rows.every(t=>Number.isSafeInteger(t.textLength))?rows.reduce((sum,t)=>sum+t.textLength,0):null};
  // Only metadata is returned. Body fetching requires explicit action.
  return result;
}
// Download from individual chunks rather than allocate a second giant string.
// Preserve a Unicode pair spanning two chunks after manual edits.
function noteBatchBlobParts(rows){
  const parts=[];
  for(const row of rows){
    let text=row.text;if(!text.length)continue;
    if(parts.length){const prev=parts[parts.length-1],last=prev.charCodeAt(prev.length-1),first=text.charCodeAt(0);
      if(last>=0xd800&&last<=0xdbff&&first>=0xdc00&&first<=0xdfff){parts[parts.length-1]=prev.slice(0,-1);text=prev.slice(-1)+text}}
    parts.push(text);
  }
  return parts;
}

function bulkText(){
  const el=$('bulkNoteText'),session=bulkNoteSession;
  if(!el||!session)return '';
  return session.raw!==null&&el.value===session.display?session.raw:el.value;
}
function updateBulkPreview(){
  const el=$('bulkNoteCount'),button=$('bulkNoteSave'),session=bulkNoteSession;
  if(!el||!button||!session)return;
  const text=bulkText(),parts=splitNoteText(text);
  el.textContent=text.length.toLocaleString()+' characters · '+parts.length.toLocaleString()+' '+(parts.length===1?'note':'notes')+' · maximum 100,000 per note';
  button.textContent='Split & save '+(parts.length?parts.length.toLocaleString()+' '+(parts.length===1?'note':'notes'):'all');
  button.disabled=session.reading||session.saving||!text.length||!$('bulkNoteTitle').value.trim();
}
function setBulkText(text,filename=''){
  const session=bulkNoteSession,editor=$('bulkNoteText');
  if(!session||!editor)return;
  editor.value=text;session.raw=text;session.display=editor.value;session.filename=filename;
  $('bulkFileStatus').textContent=filename?'Loaded '+filename+' · unchanged UTF-8 file content will be preserved.':'';
  updateBulkPreview();
}
async function readBulkNoteFile(file){
  const session=bulkNoteSession;if(!file||!session)return;
  const serial=++session.serial;session.reading=true;updateBulkPreview();
  $('bulkFileStatus').textContent='Reading '+file.name+'…';
  try{
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());
    if(bulkNoteSession!==session||session.serial!==serial||!$('bulkNoteText'))return;
    if(!text.length)throw Error('Empty file');
    const title=$('bulkNoteTitle');if(!title.value.trim())title.value=String(file.name).slice(0,160);
    setBulkText(text,cleanBulkFilename(file.name));$('bulkNoteError').textContent='';
  }catch(e){if(bulkNoteSession===session&&session.serial===serial&&$('bulkNoteError')){$('bulkNoteError').textContent='Unable to import this file. Choose a nonempty UTF-8 text/code file. Your previous draft is unchanged.';$('bulkFileStatus').textContent='File not loaded.'}}
  finally{if(bulkNoteSession===session&&session.serial===serial){session.reading=false;updateBulkPreview()}}
}
async function openBulkNoteImport(){
  if(noteSession&&!await flushNote(true))return;
  noteSession=null;clearTimeout(autosaveTimer);activeId=null;
  const category=validNoteCategory(noteCategoryFilter)?noteCategoryFilter:'';
  bulkNoteSession={raw:null,display:'',filename:'',serial:0,reading:false,saving:false};
  modal('Bulk import','<form id="bulkNoteForm" class="np-note-form np-bulk-form"><div class="formgrid"><div class="field"><label for="bulkNoteTitle">Note title</label><input id="bulkNoteTitle" autocomplete="off" maxlength="160" required placeholder="e.g. My website code"></div><div class="field"><label for="bulkNoteCategory">Category</label><select id="bulkNoteCategory"><option value="">Uncategorized</option>'+allNoteCategories().map(c=>'<option value="'+esc(c.id)+'">'+esc(noteCategoryPath(c.id))+'</option>').join('')+'</select></div></div><div class="field"><label for="bulkNoteFile">Upload a text or code file (optional)</label><input id="bulkNoteFile" type="file" accept=".html,.htm,.js,.mjs,.cjs,.css,.json,.txt,.md,.xml,.csv,.ts,.tsx,.jsx,.py,.java,.c,.cpp,.h,.sql,.yaml,.yml,text/*,application/json,application/javascript"><div id="bulkFileStatus" class="meta" role="status"></div></div><div class="field"><label for="bulkNoteText">Or paste the entire code here</label><textarea id="bulkNoteText" class="note-editor" rows="14" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" placeholder="Paste all your code at once. It will be split automatically."></textarea><div id="bulkNoteCount" class="meta" role="status"></div></div><p class="notice">Each part is a normal note in the selected category. Notes save directly to Firebase. Only import non-confidential text; keep a copy of the source file.</p><div id="bulkNoteError" class="error" role="alert"></div><div class="row np-editor-actions"><button class="primary" id="bulkNoteSave" type="submit" disabled>Split &amp; save all</button><button class="ghost" type="button" onclick="closeModal()">Cancel</button></div></form>');
  $('modal').classList.add('up-full-note');$('bulkNoteCategory').value=category;
  const editor=$('bulkNoteText');
  $('bulkNoteTitle').addEventListener('input',updateBulkPreview);
  $('bulkNoteFile').addEventListener('change',e=>readBulkNoteFile(e.target.files?.[0]));
  editor.addEventListener('input',()=>{if(!bulkNoteSession)return;bulkNoteSession.serial++;bulkNoteSession.reading=false;bulkNoteSession.raw=null;bulkNoteSession.display=editor.value;$('bulkFileStatus').textContent='';$('bulkNoteError').textContent='';updateBulkPreview()});
  editor.addEventListener('paste',e=>{
    if(!e.clipboardData||editor.selectionStart!==0||editor.selectionEnd!==editor.value.length)return;
    const text=e.clipboardData.getData('text/plain');if(!text)return;
    e.preventDefault();bulkNoteSession.serial++;bulkNoteSession.reading=false;setBulkText(text);$('bulkNoteError').textContent='';
  });
  $('bulkNoteForm').onsubmit=async e=>{
    e.preventDefault();const session=bulkNoteSession;if(!session||session.reading||session.saving)return;
    const selected=$('bulkNoteCategory').value,title=$('bulkNoteTitle').value,text=bulkText(),filename=session.filename;
    session.saving=true;updateBulkPreview();$('bulkNoteSave').textContent='Saving all parts…';
    const fields=['bulkNoteTitle','bulkNoteCategory','bulkNoteFile','bulkNoteText'].map(k=>$(k));fields.forEach(el=>el.disabled=true);
    const result=await saveNoteBatch(text,title,selected,filename);
    if(bulkNoteSession!==session)return;
    session.saving=false;fields.forEach(el=>el.disabled=false);
    if(!result.ok){$('bulkNoteError').textContent=result.error;updateBulkPreview();return}
    bulkNoteSession=null;await closeModal();noteCategoryFilter=selected;noteQuery='';noteShelf='active';view='notepad';render();
    notify(result.total+' '+(result.total===1?'note':'notes')+' saved online as a group');
  };
  updateBulkPreview();
}
function renderBatchActions(anchorId){
  const result=collectNoteBatch(anchorId,false),info=result.info;
  const detail=result.ok?result.rows.length+' / '+info.total+' parts available'+(result.characters===null?' · contents on demand':' · '+result.characters.toLocaleString()+' characters'):result.available!==undefined?result.available+' / '+info.total+' parts available':'';
  const missing=result.missing?.length?'<p class="muted">Missing parts: '+esc(result.missing.slice(0,30).join(', ')+(result.missing.length>30?', …':''))+'</p>':'';
  const changed=result.ok&&result.characters!==null&&result.characters!==info.originalLength?'<p class="notice">The current combined character count differs from the original import. Export includes your latest edits.</p>':'';
  return '<div class="np-batch-summary"><h3>'+esc(info?.name||'Imported notes')+'</h3><p class="meta">'+esc(detail)+'</p>'+(info?'<p class="meta">File: '+esc(info.filename)+'</p>':'')+(result.ok?'<p class="muted">Combines the current contents in original part-number order, without extra separators. Downloading creates a file on this device; copying uses the system clipboard.</p>':'<p class="error">'+esc(result.error)+'</p>')+missing+changed+'<div class="row"><button class="primary" data-id="'+esc(anchorId)+'" onclick="copyNoteBatch(this.dataset.id)" '+(!result.ok?'disabled':'')+'>Copy all parts</button><button data-id="'+esc(anchorId)+'" onclick="downloadNoteBatch(this.dataset.id)" '+(!result.ok?'disabled':'')+'>Download combined file</button><button class="ghost" data-id="'+esc(anchorId)+'" onclick="refreshNoteBatch(this.dataset.id)">Refresh</button><button class="ghost" onclick="closeModal()">Close</button></div><div class="meta" id="noteBatchStatus" role="status"></div></div>';
}
async function openNoteBatch(anchorId){
  if(noteSession&&!await flushNote(true))return;
  noteSession=null;clearTimeout(autosaveTimer);activeId=null;$('modal').classList.remove('up-full-note');modal('All parts',renderBatchActions(anchorId));
}
function refreshNoteBatch(anchorId){if($('noteBatchStatus'))$('modalBody').innerHTML=renderBatchActions(anchorId)}
async function fetchBatchBodies(meta){
 const rows=[];
 for(let i=0;i<meta.rows.length;i+=8){
  if(endingDeviceSession)throw Error('Session ended');
  const group=meta.rows.slice(i,i+8);
  rows.push(...await Promise.all(group.map(async t=>({id:t.id,text:await readNoteBody(t)}))));
 }
 if(endingDeviceSession)throw Error('Session ended');
 return rows;
}
async function copyNoteBatch(anchorId,button){
 const result=collectNoteBatch(anchorId,false);if(!result.ok){notify(result.error);refreshNoteBatch(anchorId);return}
 if(button){button.disabled=true;button.textContent='Copying…'}
 try{
  const el=$('noteBatchStatus');if(el)el.textContent='Retrieving selected parts…';
  const count=await copyRequestedText(async()=>{const rows=await fetchBatchBodies(result);return rows.map(t=>t.text).join('')});
  if(button?.isConnected){button.textContent='Copied';setTimeout(()=>{button.textContent='Copy all';button.disabled=false},1800)}
  notify('Copied '+result.rows.length+' parts · '+count.toLocaleString()+' characters');
  const status=$('noteBatchStatus');if(status)status.textContent='Complete text copied.';
 }catch(e){if(button?.isConnected){button.textContent='Copy all';button.disabled=false}if(!endingDeviceSession){notify('Copy failed: '+String(e.message||e));const el=$('noteBatchStatus');if(el)el.textContent='Unable to copy. Refresh and retry, or download the file.';scheduleSync(0)}}
}
async function downloadNoteBatch(anchorId){
 const result=collectNoteBatch(anchorId,false);if(!result.ok){notify(result.error);refreshNoteBatch(anchorId);return}
 try{
  const rows=await fetchBatchBodies(result);if(endingDeviceSession)return;
  const url=URL.createObjectURL(new Blob(noteBatchBlobParts(rows),{type:'application/octet-stream'})),a=document.createElement('a');a.href=url;a.download=cleanBulkFilename(result.info.filename);a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  const el=$('noteBatchStatus');if(el)el.textContent='Download started.';notify('Download started');
 }catch(e){if(!endingDeviceSession){notify('Download failed: '+String(e.message||e));scheduleSync(0)}}
}
function notePasteFits(current,start,end,pasted){
  return current.length-(end-start)+pasted.replace(/\r\n?/g,'\n').length<=100000;
}
async function editNote(id){
  if(noteSession&&!await flushNote(true))return;
  const existing=id?db.items[id]:null;if(id&&(existing?.type!=='note'||existing.trashedAt))return notify('Note is not available');
  const serial=++noteOpenSequence;noteReadAbort?.abort();noteReadAbort=null;noteSession=null;clearTimeout(autosaveTimer);let body='';
  if(existing){
   noteLoading=true;activeId=null;modal('Open note','<p class="muted">Retrieving note from Firebase…</p>');
   const controller=new AbortController();noteReadAbort=controller;
   try{body=await readNoteBody(existing,controller.signal)}
   catch(e){if(serial===noteOpenSequence&&!endingDeviceSession){noteLoading=false;old_closeModal();notify(String(e.message||e));scheduleSync(0)}return}
   if(serial!==noteOpenSequence||endingDeviceSession)return;
   noteReadAbort=null;noteLoading=false;
  }
  if(endingDeviceSession)return;

  activeId=null;const noteId=id||'note-'+uid(),category=existing?noteCategoryId(existing):validNoteCategory(noteCategoryFilter)?noteCategoryFilter:'';
  noteSession={id:noteId,base:existing?.updatedAt||'',original:existing?{...existing}:null,dirty:false,historyCaptured:false,editVersion:0,saving:null};
  modal(existing?'Edit note':'New note','<form id="noteForm" class="np-note-form np-plain-note"><div class="formgrid"><div class="field"><label for="noteTitle">Title</label><input id="noteTitle" autocomplete="off" maxlength="200" value="'+esc(existing?.title||'')+'" placeholder="Untitled note"></div><div class="field"><label for="noteCategory">Category</label><select id="noteCategory"><option value="">Uncategorized</option>'+allNoteCategories().map(c=>'<option value="'+esc(c.id)+'" '+(c.id===category?'selected':'')+'>'+esc(noteCategoryPath(c.id))+'</option>').join('')+'</select></div></div><div class="field"><label for="noteText">Note</label><textarea id="noteText" class="note-editor" maxlength="100000" rows="20" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" placeholder="Write notes or paste code here…"></textarea><div class="split np-plain-status"><div id="noteAutoStatus" class="meta" role="status">Changes save automatically.</div><div id="noteCount" class="meta"></div></div></div><div class="row np-editor-actions"><button class="primary" type="submit">Save & close</button><button type="button" class="ghost" onclick="closeModal()">Close</button>'+(existing?(noteBatchInfo(existing)?'<button type="button" class="ghost" data-id="'+esc(noteId)+'" onclick="openNoteBatch(this.dataset.id)">All parts</button>':'')+'<button type="button" class="danger ghost" data-id="'+esc(noteId)+'" onclick="deleteNote(this.dataset.id)">Delete</button>':'')+'</div>'+(existing?'<details class="np-note-organization"><summary class="meta">Other note actions</summary><div class="row"><button type="button" class="ghost" onclick="toggleEditorNoteFlag(\'pinned\')">'+(existing.pinned?'Unpin':'Pin')+'</button><button type="button" class="ghost" onclick="toggleEditorNoteFlag(\'archived\')">'+(existing.archived?'Unarchive':'Archive')+'</button></div></details>':'')+'</form>');
  $('modal').classList.add('up-full-note');
  $('noteCategory').value=category;
  const editor=$('noteText');editor.value=body;
  noteSession.rawText=body;noteSession.displayText=editor.value;body='';
  if(window.watchAccess?.addNoteCopy){
    const label=$('noteForm').querySelector('label[for="noteText"]');
    const header=document.createElement('div');header.className='split';
    label.before(header);header.append(label);
    const session=noteSession;
    window.watchAccess.addNoteCopy(header,editor,()=>editor.value===session.displayText?session.rawText:editor.value);
  }
  const update=()=>{$('noteCount').textContent=(editor.value===noteSession.displayText?noteSession.rawText:editor.value).length.toLocaleString()+' / 100,000 characters'};
  const dirty=()=>{if(!noteSession)return;noteSession.dirty=true;noteSession.editVersion++;update();$('noteAutoStatus').textContent='Unsaved changes…';clearTimeout(autosaveTimer);autosaveTimer=setTimeout(()=>flushNote(false),1800)};
  for(const k of ['noteTitle','noteText','noteCategory'])$(k).addEventListener('input',dirty);
  editor.addEventListener('paste',e=>{
    if(!e.clipboardData)return;
    const pasted=e.clipboardData.getData('text/plain');
    if(!notePasteFits(editor.value,editor.selectionStart,editor.selectionEnd,pasted)){
      e.preventDefault();
      const remaining=100000-editor.value.length+(editor.selectionEnd-editor.selectionStart);
      notify('Paste exceeds the 100,000-character limit. '+remaining.toLocaleString()+' characters available. Paste the remaining code into another note.');
    }
  });
  $('noteForm').onsubmit=async e=>{e.preventDefault();if(await flushNote(true))await closeModal()};
  update();
}
async function flushNote(interactive=false){
  clearTimeout(autosaveTimer);const session=noteSession;
  if(!session)return true;
  if(session.saving){const pending=session.saving,ok=await pending;if(session.saving===pending)session.saving=null;if(!ok)return false;if(noteSession!==session)return true;return session.dirty?flushNote(interactive):true}
  if(!session.dirty)return true;
  if(!$('noteText'))return false;
  const job=saveNoteDraft(session,interactive);session.saving=job;
  const ok=await job;if(session.saving===job)session.saving=null;
  if(!ok)return false;
  if(noteSession===session&&session.dirty){if(interactive)return flushNote(true);clearTimeout(autosaveTimer);autosaveTimer=setTimeout(()=>flushNote(false),500)}
  return true;
}
function showNoteConflict(session){
 if(noteSession!==session||endingDeviceSession)return;
 const status=$('noteAutoStatus');if(!status)return;
 status.textContent='Changed or deleted on another device. Your draft has not overwritten the online note.';
 const actions=document.createElement('span');actions.className='inline-conflict-actions';
 const copy=document.createElement('button');copy.type='button';copy.className='ghost';copy.textContent='Save as new note';
 copy.onclick=async()=>{
  if(noteSession!==session||session.saving||endingDeviceSession)return;
  session.id='note-'+uid();session.base='';session.original=null;session.historyCaptured=false;session.dirty=true;
  if(await flushNote(true))await closeModal();
 };
 const discard=document.createElement('button');discard.type='button';discard.className='ghost';discard.textContent='Discard draft';
 discard.onclick=()=>{
  if(noteSession!==session||session.saving||endingDeviceSession)return;
  session.rawText='';session.displayText='';session.original=null;session.dirty=false;closeModal();
 };
 actions.append(copy,discard);status.append(actions);
}
async function saveNoteDraft(s,interactive){
  const title=$('noteTitle').value.trim()||'Untitled note',display=$('noteText').value,text=display===s.displayText?s.rawText:display,selected=$('noteCategory').value,categoryId=validNoteCategory(selected)?selected:'',color=noteColor(s.original),version=s.editVersion;
  if(text.length>100000){$('noteAutoStatus').textContent='Note exceeds 100,000 characters. Shorten it before saving.';if(interactive)notify('Maximum 100,000 characters per note');return false}
  if(!text.trim()&&title==='Untitled note'&&!db.items[s.id]){s.dirty=false;return true}
  let old=db.items[s.id];
  if((old?.updatedAt||'')!==s.base||db.deleted[s.id]&&db.deleted[s.id]>s.base){
    showNoteConflict(s);return false;
  }
  // No stored previous versions.
  $('noteAutoStatus').textContent='Saving to Firebase…';
  if(!await recordUpdate({...old,id:s.id,type:'note',title,text,categoryId,color:old?.color??color,addedAt:old?.addedAt||now()},true)){
    if(noteSession===s&&$('noteAutoStatus'))$('noteAutoStatus').textContent='Not saved. Your draft is still here. Try Save & close again.';return false
  }
  if(endingDeviceSession||noteSession!==s||!db.items[s.id])return false;
  s.base=db.items[s.id].updatedAt;s.rawText=text;s.displayText=display;s.dirty=s.editVersion!==version;s.historyCaptured=true;
  if(noteSession===s&&$('noteAutoStatus'))$('noteAutoStatus').textContent=s.dirty?'Unsaved changes…':'Saved online';
  renderNoteList();return true;
}
async function closeModal(){
  if(noteLoading){noteOpenSequence++;noteReadAbort?.abort();noteReadAbort=null;noteLoading=false;old_closeModal();return true}
  if(bulkNoteSession?.saving)return false;
  // Closing an unsaved bulk import discards its in-memory draft immediately.
  bulkNoteSession=null;
  if(noteSession&&$('noteText')&&!await flushNote(true))return false;
  const editor=$('noteText');if(editor)editor.value='';if(noteSession){noteSession.rawText='';noteSession.displayText='';noteSession.original=null}
  noteSession=null;noteOpenSequence++;clearTimeout(autosaveTimer);$('modal').classList.remove('up-full-note');old_closeModal();return true;
}
function cloudStatus(){return localSaving?'Saving to Firebase…':localSaveError?'Cloud save failed':navigator.onLine===false?'Offline · cannot save':syncError?'Cloud connection error':!hasServerSnapshot?'Connecting to Firebase…':syncVerified?'Saved online':'Connecting to Firebase…'}
function updateWorkspaceSync(){const note=$('catalogueSyncNote');if(note)note.hidden=syncVerified;let el=$('workspaceSync');if(!el)return;el.textContent=cloudStatus();el.title=localSaveError||syncError||'Firebase cloud-only storage';el.dataset.state=syncVerified&&!localSaving&&!localSaveError?'ok':'pending'}
function fullscreenWorkspace(){if(document.fullscreenElement){document.exitFullscreen?.().catch(()=>{});return}if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>notify('Full screen unavailable in this browser'));else notify('Use the browser full-screen option')}
function moveNav(v,dir){const order=[...navs.map(x=>x[0])].sort((a,b)=>(prefs.order.indexOf(a)<0?999:prefs.order.indexOf(a))-(prefs.order.indexOf(b)<0?999:prefs.order.indexOf(b))),i=order.indexOf(v),j=i+dir;if(i<0||j<0||j>=order.length)return;[order[i],order[j]]=[order[j],order[i]];setWorkspacePref('order',order)}
function toggleNav(v,on){const s=new Set(prefs.hiddenNav);if(on)s.delete(v);else s.add(v);setWorkspacePref('hiddenNav',[...s])}
function updateLegacyStatus(){const el=$('legacyCleanupStatus');if(el)el.textContent=legacyStatus}
async function retireOldCaches(){
 if('serviceWorker'in navigator){
  const scope=new URL('./',location.href).href,regs=await navigator.serviceWorker.getRegistrations();
  for(const reg of regs.filter(r=>r.scope===scope)){try{await reg.update()}catch{}await reg.unregister()}
 }
 if('caches'in window){const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('watch-history-shell-')||k.startsWith('watch-history-posters-')).map(k=>caches.delete(k)))}
}
async function readOldRows(){
 const rows=[];
 const raw=window.localStorage.getItem('watch-history-v1');
 if(raw){const old=JSON.parse(raw);for(const [id,item] of Object.entries(old.items||{}))rows.push({id,item,deletedAt:null});for(const [id,deletedAt] of Object.entries(old.deleted||{}))rows.push({id,item:null,deletedAt})}
 if(!window.indexedDB)return rows;
 if(indexedDB.databases&&!(await indexedDB.databases()).some(x=>x.name==='watch-history-indexed-v1'))return rows;
 const legacy=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('watch-history-indexed-v1');let absent=false;
  req.onupgradeneeded=()=>{absent=true;req.transaction.abort()};
  req.onerror=()=>absent?resolve([]):reject(req.error||Error('Cannot inspect old database'));
  req.onblocked=()=>reject(Error('Close older Watch History tabs first.'));
  req.onsuccess=()=>{const d=req.result;if(!d.objectStoreNames.contains('records')){d.close();resolve([]);return}const tx=d.transaction('records','readonly'),r=tx.objectStore('records').getAll();tx.oncomplete=()=>{d.close();resolve(r.result||[])};tx.onabort=()=>{d.close();reject(tx.error||Error('Cannot read old records'))}};
 });return rows.concat(legacy);
}
async function eraseOldLocalCopies(){
 if(window.indexedDB)await new Promise((resolve,reject)=>{
  const req=indexedDB.deleteDatabase('watch-history-indexed-v1');
  req.onsuccess=()=>resolve();req.onerror=()=>reject(req.error||Error('Could not remove old database'));
  req.onblocked=()=>{legacyStatus='Close older Watch History tabs to complete local cleanup.';updateLegacyStatus()};
 });
 for(const key of Object.keys(window.localStorage))if(key.startsWith('watch-history-'))window.localStorage.removeItem(key);
 await retireOldCaches();legacyStatus='Old Watch History browser copies cleared.';updateLegacyStatus();
}
async function checkLegacyCopies(){
 if(!hasServerSnapshot)return;
 const rows=await readOldRows();
 const oldKey=readLegacyMovieKey()||normalizeMovieKey(rows.find(r=>r.id===TMDB_SHARED_ID&&!r.deletedAt)?.item?.credential);
 if(oldKey&&!movieCredential()){
  // An older key may still be present on another device. Use it only in RAM.
  const prior=movieCredential();config.tmdb=oldKey;refreshMovieCredential(prior);
  movieKeyCheck='Recovered an older key for this session. Test it or save it explicitly in Settings.';
  legacyStatus='An older movie key was found. Old storage has been retained until you save the key online or explicitly clear old browser copies.';
  updateLegacyStatus();updateMovieCredentialStatus();return;
 }
 if(oldKey&&!normalizeMovieKey(db.items[TMDB_SHARED_ID]?.credential)){
  legacyStatus='An older movie key is not yet saved online. Old storage has been retained to avoid losing it.';
  updateLegacyStatus();return;
 }
 const uncertain=rows.filter(r=>!cloudRows.has(r.id)?!!r.item&&!r.item.trashedAt:WatchCloud.stamp(r)>WatchCloud.stamp(cloudRows.get(r.id))).length;
 if(uncertain){legacyStatus=uncertain+' older browser record(s) may be unsynced or already deleted online. They have not been uploaded or erased. Review before clearing old copies.';updateLegacyStatus();return}
 await eraseOldLocalCopies();
}
async function clearLegacyCopies(){
 if(!hasServerSnapshot)return notify('Connect to Firebase before clearing old copies.');
 try{await eraseOldLocalCopies();notify('Old local copies cleared')}catch(e){legacyStatus='Cleanup failed: '+String(e.message||e);updateLegacyStatus()}
}
async function cleanHistoricalCloudData(){
 if(!hasServerSnapshot||localSaving)return notify('Connect to Firebase first.');
 const trash=Object.values(db.items).filter(t=>t.trashedAt),versions=Object.values(db.items).filter(t=>!t.trashedAt&&t.type==='note');
 if(!trash.length&&!versions.length&&!Object.keys(db.deleted).length)return notify('No old trash or note versions found.');
 const ids=[...trash.map(t=>t.id),...versions.map(t=>t.id)];
 for(let i=0;i<ids.length;i+=20){
  const batch=ids.slice(i,i+20),result=await mutateLibrary(draft=>{
   for(const id of batch){const t=draft.items[id];if(t?.trashedAt){delete draft.items[id];delete draft.deleted[id]}else if(t?.type==='note'){const copy={...t,updatedAt:localRecordStamp(t)};delete copy.revisions;draft.items[id]=copy}}
  });if(!result.ok)return notify('Cleanup stopped: '+result.error);
 }
 const markers=Object.keys(db.deleted);
 for(let i=0;i<markers.length;i+=100){
  const result=await mutateLibrary(draft=>{for(const id of markers.slice(i,i+100))delete draft.deleted[id]});
  if(!result.ok){legacyStatus='Old contents and versions erased. '+Object.keys(db.deleted).length+' empty markers require owner-only Firebase deletion rules.';updateLegacyStatus();return}
 }
 legacyStatus='Historical cloud cleanup complete.';updateLegacyStatus();notify(legacyStatus);
}
function renderSettings(){
 if(window.watchAccess?.kind==='full')return;
 const account=cloud?.auth?.currentUser;
 $('main').innerHTML=renderPageHeader('Preferences','Settings','')+'<div id="settingsSync">'+syncPanel()+'</div>'+
 '<section class="panel"><h2>Cloud-only storage</h2><p class="muted">Notes, library and watch history save directly to Firebase. No persistent local library or backups. Closing or reloading discards working memory. Internet is required to save or load.</p><p class="notice">Cleanup buttons take effect immediately. Clear old browser copies also removes any unsynced older local records. Removing old trash and versions keeps current notes and active viewing history.</p><p id="legacyCleanupStatus" class="meta" role="status">'+esc(legacyStatus)+'</p><div class="row" style="margin-top:12px"><button onclick="clearLegacyCopies()">Clear old browser copies</button><button class="danger" onclick="cleanHistoricalCloudData()">Remove old trash and versions</button></div></section>'+
 '<section class="panel"><h3>Automatic memory clearing</h3><p class="muted">Clear the displayed library and any open notes after inactivity. No popup; unsaved text is discarded. Resume loads a fresh session. Note text is retrieved only when opened or copied.</p><label for="idleChoice">Clear after</label><select id="idleChoice" onchange="setIdleMinutes(this.value)">'+idleOptions.map(n=>'<option value="'+n+'" '+(n===idleMinutes?'selected':'')+'>'+(n?n+' minute'+(n===1?'':'s'):'Never automatically')+'</option>').join('')+'</select><div class="row" style="margin-top:12px"><button onclick="clearSession()">Clear session now</button></div><p class="notice">Only the timeout setting is kept in the URL. Clipboard and downloaded files are separate. Deletion and clearing actions run without confirmation; wait for the online save status before leaving.</p></section>'+
 '<section class="panel"><h3>Account and privacy</h3><p class="muted"><a href="./control/" target="_blank" rel="noopener">Manage Watch History access</a> · Only deployed Firebase rules enforce privacy.</p>'+(account?'<p>Signed in for this page only: '+esc(account.email||'Google account')+'</p><p class="meta">Firebase UID: '+esc(account.uid)+'</p><button onclick="secureSignOut()">Sign out</button>':'<button onclick="secureSignIn()">Sign in with Google</button>')+'</section>'+
 '<section class="panel"><h3>Movie catalogue</h3><p class="muted">A saved key remains hidden in this field. Test the connection to check whether it works. Saving for all devices stores the credential in Firebase; until owner-only rules are deployed, it may be publicly readable. Use this session to avoid saving a new credential.</p><p class="notice" id="tmdbSharedStatus" role="status"></p><div class="field"><label for="tmdbKey">TMDB credential</label><input id="tmdbKey" type="password" placeholder="Paste TMDB API key or read access token" autocomplete="off" spellcheck="false"></div><div class="row"><button onclick="configureMovieKey(\'test\')">Test connection</button><button onclick="configureMovieKey(\'session\')">Use this session</button><button class="primary" onclick="saveSharedMovieCredential()">Save key for all devices</button></div></section>'+
 '<section class="panel"><h3>Library sections</h3><div class="up-checks">'+[['summary','Library overview'],['continue','Continue watching'],['pinned','Pinned titles section']].map(([k,l])=>'<label><input type="checkbox" '+(prefs[k]?'checked':'')+' onchange="setWorkspacePref(\''+k+'\',this.checked)">'+l+'</label>').join('')+'</div></section>'+
 '<section class="panel"><h3>Customize navigation</h3>'+[...navs].sort((a,b)=>(prefs.order.indexOf(a[0])<0?999:prefs.order.indexOf(a[0]))-(prefs.order.indexOf(b[0])<0?999:prefs.order.indexOf(b[0]))).map(([v,l])=>'<div class="historyline"><label class="grow up-checkline"><input type="checkbox" '+(!prefs.hiddenNav.includes(v)?'checked':'')+' '+(v==='settings'?'disabled':'')+' onchange="toggleNav(\''+v+'\',this.checked)">'+esc(l)+'</label><button onclick="moveNav(\''+v+'\',-1)">Up</button><button onclick="moveNav(\''+v+'\',1)">Down</button></div>').join('')+'</section>'+
 '<section class="panel"><h3>Keyboard shortcuts</h3><p>Alt + L Library · Alt + S Search · Alt + N or Alt + M Notepad · Alt + C Calendar · Alt + G Global search · Alt + F Full screen</p><p class="notice">Appearance and navigation preferences last for this page only.</p></section>';
 $('main').prepend(designSettings());updateMovieCredentialStatus();
}
function stopDeviceSession(){
 savedTitleSearch.tv=savedTitleSearch.movie='';
 endingDeviceSession=true;storageReady=false;hasServerSnapshot=false;sessionAbort.abort();noteReadAbort?.abort();noteReadAbort=null;clearTimeout(idleTimer);noteOpenSequence++;noteLoading=false;
 clearTimeout(syncTimer);clearTimeout(catalogueTimer);clearTimeout(autosaveTimer);
 if(unsub){unsub();unsub=null}
 if(cloud?.auth){try{cloud.authmod.signOut(cloud.auth).catch(()=>{})}catch{}}cloud=null;
 noteSession=null;bulkNoteSession=null;delete config.tmdb;movieKeyCheck='';movieSearchProblem='';db={items:{},deleted:{}};cloudRows.clear();ephemeralPreferences.clear();
}
function repaintRemote(){
  if(endingDeviceSession)return;
  if(activeId&&db.items[activeId]?.trashedAt)closeModal();
  if((view==='library'||view==='recommend')&&(!hasServerSnapshot||$('watchLoading'))){render();updateWorkspaceSync();return}
  if((view==='library'||view==='discover')&&query.trim()&&$('results')){refreshActiveSearchResults();updateSyncDisplay();if(activeId&&!db.items[activeId])closeModal()}else if(['calendar','collections','global'].includes(view)&&!$('modal').open)render();else old_repaintRemote();
  updateWorkspaceSync();
}
function initUpgrade(){
  if(!Array.isArray(prefs.hiddenNav))prefs.hiddenNav=[];if(!Array.isArray(prefs.order))prefs.order=[];
  applyWorkspacePrefs();installNoteStyles();
  const style=document.createElement('style');style.textContent=UPGRADE_CSS+APPEARANCE_CSS+".extra-import-panel{margin:10px 0;padding:12px 15px;border-color:var(--line)}.extra-import-panel p{margin:4px 0 0;font-size:12px}.extra-import-panel .split{gap:10px;flex-wrap:wrap}"+".watching-shortcut.summary-selected{outline:1px solid var(--accent);outline-offset:-1px}"+".catalogue-result-actions{display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap;flex:0 0 auto;max-width:48%}.catalogue-result-actions button{white-space:normal}.bulk-watched-button{border-color:var(--accent2);color:var(--accent);font-weight:650}.bulk-watched-button:hover{background:var(--accent-soft)}.bulk-progress-panel .bulk-watched-button{background:var(--accent);color:var(--accent-ink);border-color:transparent}@media(max-width:720px){.catalogue-result-actions{flex-direction:column;align-items:stretch;max-width:40%}.catalogue-result-actions button{max-width:140px}.catalogue-result .grow{min-width:0}}"+".media-switch{grid-template-columns:repeat(4,minmax(0,1fr))!important}@media(max-width:720px){.media-switch{grid-template-columns:repeat(2,minmax(0,1fr))!important}}"+"\n.library-catalogue-form{display:flex;align-items:center;gap:8px;flex:1 1 560px;min-width:0}\n.library-catalogue-form input{flex:1;min-width:100px}\n.library-catalogue-form select{width:auto;max-width:34%}\n.library-catalogue-results{margin-top:16px}\n.catalogue-online-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}\n.catalogue-online-groups>.panel{margin:10px 0}\n.catalogue-online-groups>.panel:only-child{grid-column:1/-1}\n.catalogue-status{display:inline-block;font-size:12px;font-weight:650;margin-top:4px;padding:3px 8px;border-radius:6px;color:var(--muted);background:var(--panel2)}\n.catalogue-status.status-done,.catalogue-status.status-progress{color:var(--accent);background:var(--accent-soft)}\n.catalogue-status.status-saved{color:var(--text);border:1px solid var(--line)}\n.catalogue-result button{font-size:12px;padding:7px 10px}\n.catalogue-match-panel h3{margin-bottom:8px}\n.catalogue-end{margin:12px 0}\n@media(max-width:900px){.catalogue-online-groups{grid-template-columns:1fr}}\n@media(max-width:520px){.library-catalogue-form{flex-wrap:wrap;gap:6px}.library-catalogue-form input{flex:1 1 100%}.library-catalogue-form select{max-width:none;flex:1}.catalogue-result button{font-size:11px;white-space:normal;max-width:105px}.catalogue-result .poster{width:42px}}\n"+".suggested-watchlist-columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:15px 0}.suggested-watchlist-grid{display:grid;gap:6px;margin-top:8px}.suggested-pick{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:8px;padding:9px;background:var(--bg);cursor:pointer}.suggested-pick input{width:18px;height:18px;flex:none;margin-top:3px;accent-color:var(--accent)}.suggested-pick small{display:block;line-height:1.4}.suggested-pick:has(input:disabled){opacity:.65}@media(max-width:720px){.suggested-watchlist-columns{grid-template-columns:1fr}}"+"\n.media-board{display:grid;gap:16px;align-items:start;margin-top:16px;min-width:0}\n.media-board.two-media{grid-template-columns:repeat(2,minmax(0,1fr))}\n.media-board.one-media{grid-template-columns:minmax(0,1fr)}\n.media-board .media-section{min-width:0;margin:0;padding:13px;border:1px solid var(--line);border-radius:var(--radius);background:var(--panel)}\n.media-board .media-section+.media-section{border-top:1px solid var(--line);padding:13px}\n.media-board .media-section-heading{align-items:center;padding-bottom:10px;border-bottom:1px solid var(--line)}\n.media-board .media-section-heading h2{font-size:21px;margin-bottom:3px}\n.media-board .media-add{font-size:12px;padding:7px 10px;white-space:nowrap}\n.media-board .media-featured h3{font-size:13px;color:var(--accent);margin-top:12px}\n.media-board .media-featured .up-title-grid{margin-top:8px}\n.media-board.two-media .up-title-grid.compact{grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))}\n.media-board.two-media .up-title-grid.detail{grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr))}\n.media-board .media-empty{margin-bottom:0}\n@media(max-width:900px){.media-board.two-media{grid-template-columns:minmax(0,1fr)}}\n@media(max-width:720px){.media-board .media-section,.media-board .media-section+.media-section{padding:10px}.media-board .media-section-heading h2{font-size:18px}}\n"+"\n.media-switch{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0 8px}\n.media-tab{display:flex;align-items:center;justify-content:space-between;gap:6px;text-align:left;background:var(--panel);min-height:44px;padding:9px 13px}\n.media-tab strong{font-size:16px;font-variant-numeric:tabular-nums}\n.media-tab.active{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}\n.media-section{margin-top:20px}.media-section+.media-section{border-top:1px solid var(--line);padding-top:16px}\n.media-section-heading{display:flex;align-items:baseline;justify-content:space-between;gap:10px}.media-section-heading h2{font-size:20px;letter-spacing:-.3px}\n.media-empty{padding:16px;margin-top:9px}.media-empty button{margin-top:8px}\n@media(max-width:720px){.media-switch{gap:5px}.media-tab{font-size:12px;padding:8px;min-height:42px}.media-tab strong{font-size:14px}.media-section-heading h2{font-size:18px}}\n";document.head.appendChild(style);
  const watchedStyle=document.createElement('style');watchedStyle.id='viewing-highlight-styles';watchedStyle.textContent="\n/* Strong, persistent watched-state indicators; independent of theme accent. */\n.viewing-highlight-label{display:table;max-width:100%;box-sizing:border-box;margin:7px 0;padding:6px 10px;border-radius:6px;font-size:14px;line-height:1.3;font-weight:850;letter-spacing:.025em;overflow-wrap:anywhere;white-space:normal}\n.viewing-highlight-label.viewed-complete{background:#4ade80;color:#052e16;border:1px solid #86efac}\n.viewing-highlight-label.viewed-partial{background:#93c5fd;color:#172554;border:1px solid #bfdbfe}\n.up-title-grid .up-title-card.viewed-complete,.searchresult.catalogue-result.viewed-complete,.detailhero.viewed-complete,.historyline.viewed-complete{background:var(--panel);background:color-mix(in srgb,var(--panel) 82%,#16a34a 18%);border:3px solid #22c55e;border-radius:var(--radius,14px);box-shadow:inset 0 0 0 1px #22c55e35,0 0 10px #22c55e22}\n.up-title-grid .up-title-card.viewed-partial,.searchresult.catalogue-result.viewed-partial,.detailhero.viewed-partial,.historyline.viewed-partial{background:var(--panel);background:color-mix(in srgb,var(--panel) 89%,#3b82f6 11%);border:2px solid #60a5fa;border-radius:var(--radius,14px)}\n.up-title-grid .up-title-card:is(.viewed-complete,.viewed-partial) .up-title-open,.up-title-grid .up-title-card:is(.viewed-complete,.viewed-partial) .up-card-actions{background:transparent}\n.up-title-grid .up-title-card.viewed-complete .up-card-actions{border-color:#22c55e65}\n.up-title-grid .up-title-card.viewed-complete .bar i{background:#22c55e}\n.up-title-grid .up-title-card.viewed-partial .bar i{background:#60a5fa}\n.up-title-grid .up-title-card.viewed-complete:hover{border-color:#86efac}\n.up-title-grid .up-title-card.viewed-partial:hover{border-color:#bfdbfe}\n.searchresult.catalogue-result:is(.viewed-complete,.viewed-partial),.historyline:is(.viewed-complete,.viewed-partial){padding:10px;margin:5px 0}\n.detailhero:is(.viewed-complete,.viewed-partial){padding:12px}\n@media(max-width:720px){.viewing-highlight-label{font-size:12px;padding:5px 7px;letter-spacing:.02em}.up-title-grid .up-title-card.viewed-complete{border-width:3px}}\n";document.head.appendChild(watchedStyle);
  const sync=document.createElement('span');sync.id='workspaceSync';sync.className='up-sync';sync.setAttribute('role','status');$('headerAction').before(sync);
  const clear=document.createElement('button');clear.type='button';clear.id='clearSessionButton';clear.className='ghost';clear.textContent='Clear session';clear.style.cssText='font-size:11px;white-space:nowrap;padding:6px 9px';clear.onclick=clearSession;$('headerAction').before(clear);
  document.addEventListener('keydown',workspaceShortcut);
  for(const event of ['pointerdown','keydown','wheel','touchstart','input'])document.addEventListener(event,markInteraction,{capture:true,passive:true});
  scheduleIdle();
  $('modal').addEventListener('cancel',e=>{if(noteSession||bulkNoteSession||noteLoading){e.preventDefault();closeModal()}});
  window.addEventListener('pagehide',()=>{
    if(endingDeviceSession)return;stopDeviceSession();$('main').textContent='';$('modalBody').replaceChildren();$('modalTitle').textContent='';$('modal').close();$('menuStrip').style.display='none';$('navigationDrawer').close();clearActionStatus();
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&noteSession?.dirty&&!endingDeviceSession)flushNote(false)});
  // No beforeunload handler: reload and close without confirmation prompts.
  document.addEventListener('click',e=>{if(!localSaving||!e.target.closest?.('button')||e.target.closest?.('#clearSessionButton'))return;e.preventDefault();e.stopImmediatePropagation();notify('Saving to Firebase. Try again once the save completes.')},true);
  document.addEventListener('submit',e=>{if(localSaving){e.preventDefault();e.stopImmediatePropagation();notify('A cloud save is still in progress. Try again.')}},true);
  setInterval(updateWorkspaceSync,2000);
}

function workspaceShortcut(e){
  if(!storageReady||!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.isComposing||e.defaultPrevented||$('modal').open)return;
  const k=String(e.key||'').toLowerCase();
  if(k==='n'||k==='m'){
    e.preventDefault();
    if(view!=='notepad')go('notepad');
    else closeNavigation();
    return;
  }
  if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable)return;
  const map={l:'library',s:'discover',c:'calendar',g:'global'};
  if(map[k]){e.preventDefault();go(map[k])}
  else if(k==='f'){e.preventDefault();fullscreenWorkspace()}
}
async function boot(){
 try{
  const u=new URL(location.href);if(u.searchParams.has('device')){u.searchParams.delete('device');history.replaceState(null,'',u.href)}
  if(window.watchAccess?.kind!=='full'&&u.searchParams.get('cleared')==='1'){endingDeviceSession=true;showClearedSession();return}
  storageReady=true;initUpgrade();
  const launch=u.searchParams.get('watchlist');if(launch==='suggested'||launch==='english100'||launch==='movies100')view='recommend';else if(['recent','recent100','watchlist'].includes(launch))filter='Watchlist';
  render();
 }catch(e){console.error('Watch History startup:',e);window.showStartupError(e);return}
 retireOldCaches().catch(()=>{});initCloud();
 setInterval(()=>{if(endingDeviceSession)return;queueCatalogue(0);if(checkIdle())return;if(!window.watchAccess&&document.visibilityState==='visible')scheduleSync(0)},60000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
