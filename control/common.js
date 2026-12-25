import {initializeApp,deleteApp} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import * as F from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const config={"apiKey":"AIzaSyAElKsas-xDbhIys7fqWr6K8XivQ63km8Y","authDomain":"watch-history-31e22.firebaseapp.com","projectId":"watch-history-31e22","storageBucket":"watch-history-31e22.firebasestorage.app","messagingSenderId":"832131698577","appId":"1:832131698577:web:83e3fc7e0197bac8169430"};
const app=initializeApp(config,'watch-history-public');
export const auth=A.initializeAuth(app,{persistence:A.inMemoryPersistence,popupRedirectResolver:A.browserPopupRedirectResolver});
export const db=F.initializeFirestore(app,{localCache:F.memoryLocalCache()});
export {A,F};
export const gatePath='whGate/current', source='publicWatchHistory', forever=253402300799000;
export const doc=p=>F.doc(db,p), col=p=>F.collection(db,p), get=p=>F.getDocFromServer(doc(p));
export const stamp=F.serverTimestamp, random=(n=12)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
export const writer=random();
export const pulse=batch=>batch.set(doc('whPulse/latest'),{writer,at:stamp()});
// Verification uses fresh, random, nonexistent document names. No owner content is fetched.
export async function checkBoundary(checkGuest=false){
 const tmp=initializeApp(config,'watch-check-'+random()),a=A.initializeAuth(tmp,{persistence:A.inMemoryPersistence});
 const instance=F.initializeFirestore(tmp,{localCache:F.memoryLocalCache()});
 const blocked=async()=>{
  for(const path of ['whAdmin','publicWatchHistory']){
   try{await F.getDocFromServer(F.doc(instance,path,'wh-check-'+random()))}
   catch(e){if(e.code==='permission-denied')continue;throw e}
   throw Error('Owner-only rules are missing. Publish the Watch History rules before activating sharing.');
  }
 };
 try{
  await blocked();
  if(checkGuest){
   await A.signInAnonymously(a);
   await blocked();
   await F.getDocFromServer(F.doc(instance,'whGrants',a.currentUser.uid));
  }
 }finally{await deleteApp(tmp)}
}
export const ownerLogin=async()=>{const provider=new A.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});return (await A.signInWithPopup(auth,provider)).user};
export const visitorLogin=async()=>auth.currentUser?.isAnonymous?auth.currentUser:(await A.signInAnonymously(auth)).user;
export const $=id=>document.getElementById(id);
export const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const fmt=(ms,short=false)=>ms>=forever?'Until switched off':new Date(ms).toLocaleString(undefined,short?{hour:'numeric',minute:'2-digit'}:{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
export const left=end=>{if(end>=forever)return 'No timer';const n=Math.max(0,Math.ceil((end-Date.now())/1000));return n>172800?Math.ceil(n/86400)+' days':(n>=3600?Math.floor(n/3600)+'h ':'')+Math.floor(n/60)%60+'m '+String(n%60).padStart(2,'0')+'s'};
export const open=p=>!!p?.enabled&&p.start<=Date.now()&&p.end>Date.now();
export const usable=(p,g)=>p&&g&&p.epoch===g.epoch&&p.start<=Date.now()&&p.end>Date.now()&&(p.kind!=='public'||(open(g)&&g.rev===p.rev));
export const labels={tv:'TV shows',movie:'Movies',history:'Watch history',note:'Notepad',edit:'Add and edit',delete:'Delete',transfer:'Import and export',picks:'Selected titles',full:'Full workspace'};
export const summary=scopes=>scopes.map(x=>labels[x]).join(' · ');
export const device=()=>{const ua=navigator.userAgent;return (/Edg/.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Browser')+' on '+(/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'device')};
export const policy=({epoch,rev,start,end,scopes})=>({epoch,rev,start,end,scopes});
export const grant=(p,kind,token='',label=device())=>({...policy(p),kind,token,label,issued:stamp(),last:stamp()});
export const blank=()=>({schema:1,enabled:false,start:0,end:0,scopes:['tv','movie'],rev:random(),epoch:random()});
export const event=(batch,title,detail='')=>batch.set(F.doc(col('whLog')),{title,detail,at:stamp()});
export const message=e=>({
 'auth/operation-not-allowed':'Enable this sign-in method in Firebase Authentication first.',
 'auth/configuration-not-found':'Set up Google and Anonymous sign-in in Firebase Authentication.',
 'auth/unauthorized-domain':'Add '+location.hostname+' to Authorized domains in Firebase Authentication.',
 'auth/popup-closed-by-user':'Sign-in was closed. Try again when ready.',
 'auth/popup-blocked':'Allow the Google sign-in window for this site.',
 'auth/cancelled-popup-request':'Sign-in was cancelled.',
 'auth/network-request-failed':'The sign-in service is unreachable. Check your connection.',
 'permission-denied':'Access denied. The permission has changed or expired.',
 'unavailable':'Firebase is unreachable. Check your connection and retry.',
 'resource-exhausted':'The Firebase usage limit was reached. Try again later.',
 'not-found':'That item is no longer available. Refresh and try again.'
}[e?.code]||e.message||'Something went wrong. Please try again.');
let timer;
export function notify(s,error=false){
 const el=$('toast');if(!el)return;
 el.innerText=s;el.className=error?'toast error':'toast';el.hidden=false;clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,error?9000:3400);
}
export function action(fn){
 return async e=>{e?.preventDefault();const b=e?.currentTarget;
 if(b?.disabled)return;
 if(b)b.disabled=true;
 try{await fn(e)}catch(err){notify(message(err),true)}finally{if(b)b.disabled=false}};
}
export const icon=(k,size=20)=>`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${({
 lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20',
 devices:'M13 17H3a1 1 0 0 1-1-1V5h17v3 M7 20h5 M10 17v3 M16 11h6v10h-6z',
 link:'M9 15l6-6 M7 12l-2 2a4 4 0 0 0 6 6l3-3 M17 12l2-2a4 4 0 1 0-6-6l-3 3',
 clock:'M3 12a9 9 0 1 1 3 6.7 M3 6v6h6 M12 7v5l3 2',
 close:'M6 6l12 12M6 18 18 6',forward:'M5 12h14m-6-6 6 6-6 6',
 exit:'M10 4H4v16h6 M9 12h12m-5-5 5 5-5 5', shield:'M12 2l8 3v6q0 7-8 11Q4 18 4 11V5z M8.5 12l2.5 2.5 4.5-5',
 plus:'M12 4v16 M4 12h16',check:'M4 12l5 5L20 6',play:'M6 4v16l13-8z',
 copy:'M8 8h12v13H8z M4 16V3h12',refresh:'M21 12a9 9 0 1 1-3-7l2 2 M20 2v5h-5',
 settings:'M3 7h4m4 0h10 M3 17h10m4 0h4 M7 5h4v4H7z M13 15h4v4h-4z'
})[k]}"></path></svg>`;
export const brand=(tag='Access controller')=>`<div class="brand"><span class="mark">${icon('play',23)}</span><div><b>Watch History</b><small>${tag}</small></div></div>`;
export const copy=async val=>{try{await navigator.clipboard.writeText(val);notify('Copied')}catch{throw Error('Select and copy the text shown on screen.')}};
export function qrBox(encoder,url){
 const q=encoder(0,'M');q.addData(url);q.make();return '<div class="qr">'+q.createSvgTag({cellSize:4,margin:16,scalable:true})+'</div>';
}
export function project(i){
 if(!i||!['movie','tv'].includes(i.type)||i.trashedAt)return null;
 const entries=i.type==='movie'?(i.movieWatched?.at?[i.movieWatched.at]:[]):Object.values(i.seasons||{}).flatMap(s=>(s.episodes||[]).filter(e=>e.watched?.at).map(e=>({at:String(e.watched.at),s:Number(s.number)||0,e:Number(e.number)||0})));
 return {type:i.type,card:{title:String(i.title),year:i.year??''},progress:entries.length?{entries}:null};
}
export const pathFor=(t,part,id)=>'whShelf/'+t+'/'+part+'/'+id;
// Extra writes for the owner's REST batch. Card and original change atomically.
export function mirrors(prefix,before,after,id,encode){
 const prev=project(before),next=project(after),writes=[];
 for(const type of new Set([prev?.type,next?.type].filter(Boolean))){
  for(const [part,key] of [['cards','card'],['progress','progress']]){
   const a=prev?.type===type?prev[key]:null,b=next?.type===type?next[key]:null;
   if(JSON.stringify(a)===JSON.stringify(b))continue;
   const name=prefix+'/'+pathFor(type,part,id);
   writes.push(b?{update:{name,fields:encode(b)}}:{delete:name});
  }
 }
 return writes;
}
