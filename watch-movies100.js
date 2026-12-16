
/* One-time 100-movie addition. Use the existing TMDB credential and Firebase
   connection; no new accounts, storage, automatic imports or placeholder cards. */
const MOVIE100_ID='settings-watchlist-import-english-movies100-2016-v1',MOVIE100_TARGET=100;
let movieImportBusy=false,movieImportPause=false,movieImportMessage='',movieImportContext=null,movieImportLastRequest=0;
function movieImportRecord(t,id){
 return !!t&&t.id===id&&t.type==='watchlist-import'&&t.title==='English US UK 100-movie import'&&t.batch==='english-movies100-2016-v1'&&typeof t.updatedAt==='string'&&Array.isArray(t.addedIds)&&t.addedIds.length<=MOVIE100_TARGET&&new Set(t.addedIds).size===t.addedIds.length&&t.addedIds.every(x=>/^tmdb-movie-[0-9]+$/.test(x))
}
function movieImportMarker(){const m=db.items[MOVIE100_ID];return movieImportRecord(m,MOVIE100_ID)?m:null}
function movieImportCount(){return movieImportMarker()?.addedIds.length||0}
function movieImportNames(t){return [t.title,t.original_title,...(Array.isArray(t.aliases)?t.aliases:[])].map(lookupName).filter(Boolean)}
function movieImportExisting(t,items=db.items){
 const id='tmdb-movie-'+String(t.externalId||t.id).replace(/^tmdb-movie-/,'');
 const names=movieImportNames(t),year=String(t.year||t.release_date?.slice(0,4)||'');
 return Object.values(items).some(x=>x?.type==='movie'&&(x.id===id||x.source==='tmdb'&&String(x.externalId)===id.slice(11)||(!x.year||!year||String(x.year)===year)&&movieImportNames(x).some(n=>names.includes(n))))
}
function movieImportPreviouslySuggested(t){
 const names=movieImportNames(t),year=String(t.year||t.release_date?.slice(0,4)||'');
 return [...WATCHLIST_PICKS,...EXTRA_WATCHLIST_PICKS].some(p=>p[0]==='movie'&&p[2]===year&&names.includes(lookupName(p[1])))
}
function movieImportPanelHTML(){
 const n=movieImportCount(),done=n>=MOVIE100_TARGET,connected=!!cloud&&hasServerSnapshot&&navigator.onLine!==false,keyReady=!!movieCredential(),ready=connected&&keyReady;
 const message=movieImportMessage||(done?'100 new movies were saved by this one-time import.':'Find English-language US and UK films released from 2016 onward, prioritizing popular crime, mystery, thriller, science-fiction, action, horror and drama films.');
 return '<section class="panel extra-import-panel" id="movie100Panel" role="region" aria-label="English movie import"><div class="split"><div class="grow"><h3 style="margin:0 0 5px">100 more English-language movies</h3><div class="meta">US / UK · 2016 onward · '+n+' / '+MOVIE100_TARGET+' added online</div></div><div class="row">'+(done?'':movieImportBusy?'<button type="button" class="ghost" onclick="pauseMovieImport()">Pause import</button>':'<button type="button" class="primary" onclick="runMovieImport()" '+(!ready?'disabled':'')+'>'+(n?'Add remaining '+(MOVIE100_TARGET-n):'Add 100 movies')+'</button>')+'</div></div><div class="bar" style="margin:10px 0"><i style="width:'+n+'%"></i></div><p class="muted" role="status" aria-live="polite">'+esc(message)+'</p>'+(!done&&!connected?'<p class="meta">Connect to your existing Firebase library first.</p>':'')+(!done&&connected&&!keyReady?'<p class="notice">Your existing TMDB key is required for the movie catalogue. <button type="button" class="ghost" onclick="go(\'settings\')">Open Settings</button></p>':'')+'<p class="meta">Catalogue: <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>. Each film must have English original language, verified US/GB-only production-country metadata, a released date and a working poster. Existing titles, known deleted IDs and previously suggested movies are skipped. '+(done?'Deleting a title does not restart the batch.':'Keep this page visible during import. Progress saves in small batches and can be resumed.')+'</p></section>'
}
function updateMovieImportPanel(){if(!endingDeviceSession){const el=$('movie100Panel');if(el){if(movieImportCount()>=MOVIE100_TARGET)el.remove();else el.outerHTML=movieImportPanelHTML()}}}
function pauseMovieImport(){movieImportPause=true;movieImportMessage='Pausing after this lookup; saving verified films…';updateMovieImportPanel()}
function movieImportAlive(){
 const ctx=movieImportContext;
 return !!ctx&&!endingDeviceSession&&!sessionAbort.signal.aborted&&cloud===ctx.cloud&&hasServerSnapshot&&navigator.onLine!==false&&document.visibilityState!=='hidden'&&movieCredential()===ctx.key&&(cloud.auth?.currentUser?.uid||'')===ctx.uid
}
function movieImportDateOK(d){
 return typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>='2016-01-01'&&d<=today()&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d
}
function movieImportPosterOK(p){return typeof p==='string'&&/^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(p)}
function movieImportCandidateOK(d){
 return !!d&&Number.isSafeInteger(d.id)&&d.id>0&&typeof d.title==='string'&&!!d.title.trim()&&d.original_language==='en'&&d.adult===false&&d.video!==true&&movieImportDateOK(d.release_date)&&movieImportPosterOK(d.poster_path)&&!(d.genre_ids||[]).some(g=>g===99||g===10770)
}
function movieImportEligible(d,id,country){
 if(!movieImportCandidateOK(d)||d.id!==id||d.status!=='Released'||!Number.isFinite(d.runtime)||d.runtime<60||!Array.isArray(d.production_countries)||!d.production_countries.length||!Array.isArray(d.genres)||!d.genres.length||d.genres.some(g=>g.id===99||g.id===10770))return false;
 const countries=d.production_countries.map(c=>c?.iso_3166_1);
 if(!countries.includes(country)||!countries.every(c=>c==='US'||c==='GB'))return false;
 if(Array.isArray(d.origin_country)&&d.origin_country.length&&(!d.origin_country.every(c=>c==='US'||c==='GB')||!d.origin_country.some(c=>countries.includes(c))))return false;
 return true
}
async function movieImportRequest(path){
 for(let attempt=0;attempt<3;attempt++){
  if(!movieImportAlive())throw Error('Import paused.');
  const wait=Math.max(0,400-(Date.now()-movieImportLastRequest));if(wait)await new Promise(r=>setTimeout(r,wait));
  if(!movieImportAlive())throw Error('Import paused.');
  const ctl=new AbortController(),abort=()=>ctl.abort(),timer=setTimeout(abort,15000);
  sessionAbort.signal.addEventListener('abort',abort,{once:true});movieImportLastRequest=Date.now();
  try{return await tmdbRequestWithKey(movieImportContext.key,path,ctl.signal)}
  catch(e){
   if(e.status===429&&attempt<2){await new Promise(r=>setTimeout(r,5000*(attempt+1)));continue}
   throw e
  }finally{clearTimeout(timer);sessionAbort.signal.removeEventListener('abort',abort)}
 }
 throw Error('TMDB request limit reached.')
}
function movieImportDiscoverPath(country,year,page){
 const last=String(year)===today().slice(0,4)?today():year+'-12-31';
 const values={include_adult:'false',include_video:'false',language:'en-US',sort_by:'popularity.desc',with_original_language:'en',with_origin_country:country,'primary_release_date.gte':year+'-01-01','primary_release_date.lte':last,'vote_count.gte':'50','with_runtime.gte':'60',with_genres:'80|53|9648|878|28|18|27',page:String(page)};
 return '/discover/movie?'+Object.entries(values).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&')
}
async function movieImportResolve(p,country){
 const id='tmdb-movie-'+p.id;
 if(db.items[id]||db.deleted[id]||cloudRows.has(id)||movieImportMarker()?.addedIds.includes(id)||movieImportExisting(p)||movieImportPreviouslySuggested(p))return {skip:true};
 const d=await movieImportRequest('/movie/'+p.id+'?language=en-US');
 if(!movieImportEligible(d,p.id,country)||movieImportExisting(d)||movieImportPreviouslySuggested(d))return null;
 const t=movieResult(d);
 if(!await verifyCataloguePoster(t.poster)||!movieImportAlive())return null;
 Object.assign(t,{seasons:{},addedAt:now(),updatedAt:now(),status:'watchlist',rating:'',notes:'',runtime:d.runtime,releaseDate:d.release_date,genres:d.genres.map(g=>g.name).filter(x=>typeof x==='string'),overview:typeof d.overview==='string'?d.overview:'',language:'English',productionCountries:[...new Set(d.production_countries.map(c=>c.iso_3166_1))],movieImportBatch:'english-movies100-2016-v1'});
 return validRecord(t,t.id)?t:null
}
async function movieImportRefresh(){
 await queueStorageTask(async()=>{
  if(!movieImportAlive())throw Error('Connect to Firebase before importing.');
  const rows=await cloud.rest.list();if(!movieImportAlive())throw Error('Import paused.');
  serverGeneration++;installCloudRows(rows);hasServerSnapshot=true;syncVerified=true;syncLast=now()
 })
}
async function movieImportCommit(candidates){
 if(!candidates.length||!movieImportAlive())return 0;
 for(let attempt=0;attempt<2;attempt++){
  if(!movieImportAlive())return 0;
  const result=await mutateLibrary(draft=>{
   if(!movieImportAlive())throw Error('Import paused.');
   const old=draft.items[MOVIE100_ID],raw=cloudRows.get(MOVIE100_ID);
   if(raw&&!movieImportRecord(old,MOVIE100_ID)||draft.deleted[MOVIE100_ID])throw Error('Movie import receipt is invalid. No existing records were overwritten.');
   const added=[...(old?.addedIds||[])],newIds=[];
   for(const t of candidates){
    if(added.length>=MOVIE100_TARGET)break;
    if(added.includes(t.id)||draft.items[t.id]||draft.deleted[t.id]||cloudRows.has(t.id)||movieImportExisting(t,draft.items))continue;
    draft.items[t.id]={...t,updatedAt:localRecordStamp(null)};added.push(t.id);newIds.push(t.id)
   }
   if(newIds.length)draft.items[MOVIE100_ID]={id:MOVIE100_ID,type:'watchlist-import',title:'English US UK 100-movie import',batch:'english-movies100-2016-v1',addedIds:added,updatedAt:localRecordStamp(old)};
   return newIds.length
  });
  if(result.ok){updateMovieImportPanel();if(view==='library'&&!query.trim()&&$('cards'))renderCards();return result.value||0}
  if(attempt===1)throw Error('Firebase did not confirm this batch. Refresh and retry safely.');
  await movieImportRefresh()
 }
 return 0
}
async function runMovieImport(){
 if(movieImportBusy||endingDeviceSession||!cloud||!hasServerSnapshot||!movieCredential()||movieImportCount()>=MOVIE100_TARGET)return;
 movieImportContext={cloud,key:movieCredential(),uid:cloud.auth?.currentUser?.uid||''};
 if(!movieImportAlive()){movieImportContext=null;return}
 movieImportBusy=true;movieImportPause=false;let batch=[],skipped=0,unavailable=0,lookups=0,pages=0;
 const seen=new Set(),exhausted=new Set(),years=Array.from({length:Math.max(0,Number(today().slice(0,4))-2015)},(_,i)=>Number(today().slice(0,4))-i);
 const alive=()=>movieImportAlive()&&!movieImportPause&&movieImportCount()<MOVIE100_TARGET;
 const flush=async()=>{if(batch.length&&movieImportAlive()){await movieImportCommit(batch);batch=[]}};
 try{
  movieImportMessage='Checking your existing online library…';updateMovieImportPanel();await movieImportRefresh();
  // Rotate through both countries and release years, with reserve pages
  // for titles already owned or lacking reliable production-country data.
  outer:for(let page=1;page<=5;page++){
   for(const year of years)for(const country of ['US','GB']){
    if(!alive()||lookups>=900||pages>=110)break outer;
    const bucket=country+'-'+year;if(exhausted.has(bucket))continue;
    movieImportMessage='Finding '+(country==='US'?'American':'British')+' films from '+year+' · '+movieImportCount()+' / 100 saved online.';updateMovieImportPanel();
    let listing;try{listing=await movieImportRequest(movieImportDiscoverPath(country,year,page));pages++}
    catch(e){if(!movieImportAlive())break outer;if(e.status===401||e.status===403||e.status===429)throw e;unavailable++;continue}
    if(!Array.isArray(listing.results))throw Error('Unexpected TMDB catalogue response.');
    if(page>=Number(listing.total_pages||0)||!listing.results.length)exhausted.add(bucket);
    for(const p of listing.results){
     if(!alive()||lookups>=900)break outer;
     if(!movieImportCandidateOK(p)||p.release_date.slice(0,4)!==String(year))continue;
     // A co-production may occur in both country result sets. Check
     // the actual country metadata instead of marking it seen too early.
     const key=country+'-'+p.id;if(seen.has(key))continue;seen.add(key);
     if(db.items['tmdb-movie-'+p.id]||db.deleted['tmdb-movie-'+p.id]||cloudRows.has('tmdb-movie-'+p.id)||movieImportMarker()?.addedIds.includes('tmdb-movie-'+p.id)||movieImportExisting(p)||movieImportPreviouslySuggested(p)||batch.some(t=>t.externalId===p.id||movieImportNames(t).some(n=>movieImportNames(p).includes(n))&&String(t.year)===p.release_date.slice(0,4))){skipped++;continue}
     movieImportMessage='Checking '+p.title+' ('+year+') · '+movieImportCount()+' confirmed online · '+batch.length+' awaiting save.';updateMovieImportPanel();
     let t;try{lookups++;t=await movieImportResolve(p,country)}catch(e){if(!movieImportAlive()||movieImportPause)break outer;if(e.status===401||e.status===403||e.status===429)throw e;unavailable++;continue}
     if(t?.skip){skipped++;continue}if(!t){unavailable++;continue}
     batch.push(t);if(batch.length>=5||movieImportCount()+batch.length>=MOVIE100_TARGET)await flush()
    }
   }
  }
  await flush();
  const n=movieImportCount();
  movieImportMessage=n>=MOVIE100_TARGET?'Complete: 100 new movies saved as unwatched. Existing viewing history and notes are unchanged.':n+' of 100 saved online. '+(movieImportPause||!movieImportAlive()?'Import paused; resume to continue.':'Available verified candidates were exhausted. Resume to search again.')+' '+skipped+' existing or previously suggested candidates skipped; '+unavailable+' not verified in this run.'
 }catch(e){
  // Retain verified films even if the next metadata request fails.
  try{await flush()}catch(_){}
  movieImportMessage='Import stopped safely. '+(e.status===401||e.status===403?'TMDB rejected the existing key. Check Settings.':e.status===429?'TMDB rate limit reached; resume later.':String(e.message||'Connection unavailable.'))+' '+movieImportCount()+' / 100 saved online.'
 }
 finally{movieImportBusy=false;movieImportContext=null;if(!endingDeviceSession){updateMovieImportPanel();scheduleSync(0);queueCatalogue(2000);notify(movieImportCount()+' of 100 new movies confirmed online.')}}
}
