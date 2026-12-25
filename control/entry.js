import {A,F,auth,db,get,doc,gatePath,stamp,random,visitorLogin,ownerLogin,$,escape as esc,fmt,left,open,usable,grant,device,message,notify,action,icon,brand,qrBox,mirrors,writer} from './common.js';
import qr from './qrcode.js';
import {viewer,addNoteCopy} from './viewer.js?v=note-copy-all-1';

const params=new URLSearchParams(location.search);
const ticket=new URLSearchParams(location.hash.slice(1)).get('ticket');
if(ticket)history.replaceState(null,'',location.pathname);
const base=new URL('./',location.href);
let original=null,css=null,gate=null,session=null,stop=[],dead=false,mode='',interval=0,heartbeat=0,startRequests=false,clock=0,style;
const ownerUrl=new URL('control/',base);
const bind=(id,fn)=>{if($(id))$(id).onclick=action(fn)};
function page(){
 if(original)return;
 original=document.createDocumentFragment();
 while(document.body.firstChild)original.appendChild(document.body.firstChild);
 style=document.querySelector('head style');if(style)style.disabled=true;
 css=document.createElement('link');css.rel='stylesheet';css.href=new URL('control/control.css?v=note-copy-all-1',base);document.head.append(css);
 document.body.innerHTML='<div class="wrap narrow stack big" id="guest"></div><div id="toast" role="status" hidden></div>';
 document.documentElement.classList.remove('gate-loading');
}
function library(kind){
 if(dead)return;
 mode=kind;
 if(original){css.remove();if(style)style.disabled=false;document.body.replaceChildren(original);original=null}
 if(kind!=='legacy'){
  window.watchAccess={kind,auth,mirrors,end,leave,writer,addNoteCopy};
  let initial=true,delay;
  stop.push(F.onSnapshot(doc('whPulse/latest'),{includeMetadataChanges:true},s=>{
   if(dead||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
   if(!initial&&s.data()?.writer!==writer){
    clearTimeout(delay);delay=setTimeout(()=>{if(!dead)window.scheduleSync?.(0)},650);
   }
   initial=false;
  },()=>{if(kind==='full'&&!dead)end()}));
 }
 const s=document.createElement('script');s.src=new URL('watch-app-v31.js?v=note-copy-all-1',base);s.onerror=()=>window.showStartupError('The library could not load. Please refresh.');document.body.append(s);document.documentElement.classList.remove('gate-loading');
}
function wipe(){
 dead=true;for(const off of stop)off();stop=[];clearInterval(interval);clearInterval(heartbeat);clearInterval(clock);
 if(mode==='full')try{window.stopDeviceSession?.()}catch{}
 document.body.replaceChildren();session=null;original=null;
}
function end(reason='ended'){
 if(dead)return;
 wipe();location.replace(new URL('?locked='+reason,base));
}
async function leave(){
 if(!session||dead)return end();
 const ref=doc('whGrants/'+auth.currentUser.uid);
 document.body.replaceChildren();
 try{await Promise.race([F.updateDoc(ref,{end:0}),new Promise(resolve=>setTimeout(resolve,1300))])}catch{}
 end();
}
function landing(reason=''){
 page();mode='landing';
 $('guest').innerHTML=`<header>${brand('Library')}</header><section class="intro card stack big"><div class="tile">${icon(open(gate)?'globe':'lock',29)}</div><div class="stack small"><span class="eyebrow">Watch History</span><h1>${open(gate)?'Public access':'Private library'}</h1><p>${open(gate)?'Open the sections shared by the owner.':'Pair this browser from the controller or sign in as the owner.'}</p></div>${reason?'<div class="notice">'+esc(reason)+'</div>':''}
 ${open(gate)?'<button class="primary full" id="join">Open shared library</button>':''}<button class="full ${open(gate)?'':'primary'}" id="pairBtn">${icon('devices')} Pair this browser</button>
 <button class="full" id="ownerBtn">Owner sign-in ${icon('forward',17)}</button></section>
 <div class="wide"><a href="./control/">Open controller</a><small>Temporary browser session</small></div>`;
 bind('pairBtn',requestPair);bind('ownerBtn',owner);bind('join',()=>enterPublic());
}
async function owner(){
 await ownerLogin();
 try{await get('whAdmin/controller');if(!dead)library('owner')}catch(e){await A.signOut(auth);if(e.code!=='permission-denied')throw e;throw Error('Use the owner’s Google account.')}
}
async function requestPair(){
 if(startRequests)return;startRequests=true;
 try{
  const user=await visitorLogin();
  const nonce=random(),label=device(),until=Date.now()+180000;
  let code='';
  for(let tries=0;tries<3;tries++){
   code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
   try{await F.setDoc(doc('whPairs/'+code),{uid:user.uid,label,nonce,issued:stamp(),epoch:gate.epoch});break}
   catch(e){if(e.code!=='permission-denied'||tries===2)throw e}
  }
  const url=new URL(ownerUrl);url.hash='pair='+code+'&n='+nonce;
  mode='waiting';
  $('guest').innerHTML=`${brand('Browser approval')}<section class="card stack center"><h2>Pair this browser</h2><p>Scan with your phone camera or enter the code under Devices in the controller.</p>${qrBox(qr,url.href)}<div class="code" id="code">${code}</div><p>Screen check <b class="mint">${nonce.slice(-4).toUpperCase()}</b> · <span id="countdown" class="num">3m 00s</span></p><small>${esc(label)}</small><button id="cancel">Cancel pairing</button></section>`;
  bind('cancel',()=>end('cancelled'));
  interval=setInterval(()=>{if(Date.now()>=until)return end('expired');if($('countdown'))$('countdown').textContent=left(until)},500);
  watch(user.uid,true);
 }finally{startRequests=false}
}
async function enterPublic(){
 const user=await visitorLogin();const p=grant(gate,'public');
 await F.setDoc(doc('whGrants/'+user.uid),p);watch(user.uid);
}
async function redeem(key){
 if(!/^[a-f0-9]{48}$/.test(key))throw Error('Invalid link.');
 const user=await visitorLogin(),ref=doc('whInvites/'+key);
 await F.runTransaction(db,async tx=>{
  const link=(await tx.get(ref)).data();
  if(!link||link.used||!usable(link,gate))throw Error('Link already used or expired.');
  tx.update(ref,{used:user.uid});tx.set(doc('whGrants/'+user.uid),grant(link,'link',key));
 });
 watch(user.uid);
}
function watch(uid,wait=false){
 const ref=doc('whGrants/'+uid);
 const lose=()=>{if(!dead)end('ended')};
 stop.push(F.onSnapshot(ref,{includeMetadataChanges:true},s=>{
  if(dead||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
  if(!s.exists()&&wait&&!session)return;
  const next=s.data();if(!usable(next,gate))return lose();
  const prev=session;session=next;
  clearInterval(interval);
  if(!prev){
   clock=setInterval(()=>{if(!usable(session,gate))lose();else if($('remaining'))$('remaining').textContent=left(session.end)},1000);
   let inFlight=false;
   heartbeat=setInterval(async()=>{
    if(inFlight||dead)return;inFlight=true;
    const timeout=setTimeout(lose,15000);
    try{await F.updateDoc(ref,{last:stamp()})}catch{lose()}finally{clearTimeout(timeout);inFlight=false}
   },90000);
  }
  const full=next.kind==='pair'&&next.scopes.includes('full');
  if(full&&mode==='full')return;
  if(mode==='full')return lose();
  if(full)return library('full');
  if(!prev||prev.scopes.join()!==next.scopes.join()){
   mode='viewer';viewer(next,leave,lose).catch(lose);
  }
 },lose));
 stop.push(F.onSnapshot(doc(gatePath),s=>{
  if(dead||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
  const g=s.data();
  if(!g||g.epoch!==gate.epoch||(session&&!usable(session,g)))return lose();
  gate=g;
 },lose));
}
async function boot(){
 await auth.authStateReady();
 let snapshot;
 try{snapshot=await get(gatePath)}
 catch(e){
  // Unconfigured projects keep their existing behaviour. The original client
  // is still protected by Firebase, including on a stale deployment.
  if(e.code==='permission-denied'&&!ticket&&!params.has('pair'))return library('legacy');
  throw e;
 }
 gate=snapshot.data();
 if(!gate&&!ticket&&!params.has("pair"))return library("legacy");
 if(!gate||gate.schema!==1){landing('The owner needs to finish controller setup before browser pairing is available.');$('pairBtn').disabled=true;return}
 page();
 if(ticket){
  try{await redeem(ticket)}catch{landing('This link has been used, revoked, or expired. Ask the owner for a new link.')}
 }else if(params.has('pair')){landing();await requestPair()}
 else if(params.has('locked')||params.has('cleared')){
  const msg={expired:'Pairing code expired.',cancelled:'Pairing cancelled.',offline:'The session closed when the connection was lost.'};
  landing(msg[params.get('locked')]||'This browser session has ended.');
 }else if(open(gate)){
  try{await enterPublic()}catch(e){landing(message(e))}
 }else landing();
}
addEventListener('offline',()=>{if(session||mode==='waiting')end('offline')});
addEventListener('pagehide',()=>{if(session||mode==='waiting')wipe()});
addEventListener('pageshow',e=>{if(e.persisted&&dead)location.reload()});
document.addEventListener('visibilitychange',()=>{
 if(!session||dead)return;
 if(document.hidden)document.body.style.visibility='hidden';
 else if(!usable(session,gate))end();
 else Promise.all([get(gatePath),get('whGrants/'+auth.currentUser.uid)]).then(([g,p])=>{
  if(!usable(p.data(),g.data())||p.data().scopes.join()!==session.scopes.join())return end();
  document.body.style.visibility='';
 }).catch(()=>end('offline'));
});
boot().catch(e=>{
 if(dead)return;
 page();$('guest').innerHTML=brand('Connection')+'<div class="card stack"><h2>Cannot verify access</h2><p>'+esc(message(e))+'</p><button id="retry">Try again</button></div>';
 $('retry').onclick=()=>location.reload();
});
