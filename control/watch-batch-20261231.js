// Public catalogue facts only. No account data is included in the pool.
// Series and episode metadata adapted from TVmaze (CC BY-SA).
// https://www.tvmaze.com/api  https://creativecommons.org/licenses/by-sa/4.0/
// Movie metadata from TMDB via the public TMDB movie dataset.
// https://www.kaggle.com/datasets/asaniczka/tmdb-movies-dataset-2023-930k-movies
const count=100;
const eligibleDate=d=>movieImportDateOK(d)&&d<='2026-12-31';
const safeId=n=>Number.isSafeInteger(n)&&n>0;

function newShow([id,name,premiered,country,path,genres,runtime,status,rows]){
 if(!safeId(id)||!eligibleDate(premiered)||!['US','GB'].includes(country)||
    !/^\d+\/\d+\.(jpg|png|webp)$/.test(path)||!Array.isArray(rows)||!rows.length)return;
 const show={id,name,premiered,genres,runtime,status,image:{medium:'https://static.tvmaze.com/uploads/images/medium_portrait/'+path},
  url:'https://www.tvmaze.com/shows/'+id};
 const item=mazeResult(show);
 const eps=rows.map(([id,season,number,name,airdate,runtime])=>({id,season,number,name,airdate,runtime}));
 if(!eps.some(e=>e.airdate&&e.airdate<=today())||eps.some(e=>!safeId(e.id)||!safeId(e.season)||!safeId(e.number)))return;
 applyCatalogue(item,show,eps,null,false);
 return {...item,releaseDate:premiered,catalogueCountry:country};
}
function newFilm([id,title,release_date,countries,poster_path,genres,runtime,original_title]){
 if(!safeId(id)||!eligibleDate(release_date)||!movieImportPosterOK(poster_path)||runtime<60||
    !Array.isArray(countries)||!countries.length||countries.some(c=>c!=='US'&&c!=='GB'))return;
 return {...movieResult({id,title,release_date,poster_path,original_title}),genres,runtime,productionCountries:countries,seasons:{}};
}
function selectTitles(pool,draft){
 const used=new Set([...cloudRows.keys(),...Object.keys(draft.deleted)]);
 const seenNames={movie:new Set(),tv:new Set()};
 const names=t=>[t.title,...(Array.isArray(t.aliases)?t.aliases:[])].map(lookupName).filter(Boolean);
 for(const t of Object.values(draft.items)){
  if(t.type==='watchlist-import'&&Array.isArray(t.addedIds))for(const id of t.addedIds)used.add(id);
  if(t.type!=='movie'&&t.type!=='tv')continue;
  if(t.source==='maze')used.add('maze-'+t.externalId);
  if(t.source==='tmdb')used.add('tmdb-'+t.type+'-'+t.externalId);
  for(const n of names(t))seenNames[t.type].add(n);
 }
 const picked=[];
 for(const kind of ['tv','movie']){
  let n=0;
  for(const row of pool[kind]){
   const title=kind==='tv'?newShow(row):newFilm(row);
   if(!title||!validRecord(title,title.id)||used.has(title.id))continue;
   const aliases=names(title);
   if(!aliases.length||aliases.some(a=>seenNames[kind].has(a)))continue;
   for(const a of aliases)seenNames[kind].add(a);
   used.add(title.id);
   picked.push(title);
   if(++n===count)break;
  }
  if(n!==count)throw Error('More distinct titles needed');
 }
 return picked;
}

export async function saveBatch(owner){
 const alive=()=>!endingDeviceSession&&window.watchAccess?.kind==='owner'&&
  cloud?.auth?.currentUser?.uid===owner&&cloud.auth.currentUser.emailVerified&&!cloud.auth.currentUser.isAnonymous;
 if(!alive())throw Error('Session changed');
 const pool=await getJSON(new URL('./watch-catalogue-20261231.json',import.meta.url),{signal:sessionAbort.signal});
 const result=await mutateLibrary(draft=>{
  if(!alive()||cloudRows.has(DEC31_ID)||draft.items[DEC31_ID]||draft.deleted[DEC31_ID])throw Error('Batch already handled or session changed');
  const titles=selectTitles(pool,draft),stamp=localRecordStamp(null);
  const receipt={id:DEC31_ID,type:'watchlist-import',title:'December 31 watchlist update',batch:'20261231',
   addedIds:titles.map(t=>t.id),updatedAt:stamp};
  if(!dec31Receipt(receipt))throw Error('Incomplete selection');
  for(const t of titles){
   if(draft.items[t.id]||draft.deleted[t.id]||cloudRows.has(t.id))throw Error('Existing record');
   draft.items[t.id]={...t,language:'English',status:'watchlist',rating:'',notes:'',addedAt:stamp,updatedAt:stamp,watchlistBatch:receipt.batch};
  }
  draft.items[DEC31_ID]=receipt;
 });
 if(!result.ok||!result.changed||!dec31Receipt(db.items[DEC31_ID]))throw Error('No receipt');
}
