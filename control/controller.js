import {A,F,checkBoundary,auth,db,doc,col,get,gatePath,source,forever,stamp,random,ownerLogin,$,escape as esc,fmt,left,open,usable,labels,summary,blank,grant,event,message,notify,action,icon,brand,copy,qrBox,project,pathFor} from './common.js';
import qr from './qrcode.js';

const home=new URL('../',location.href).href, consoleBase='https://console.firebase.google.com/project/watch-history-31e22/';
const inviteHash=new URLSearchParams(location.hash.slice(1)), code=inviteHash.get('pair'), challenge=inviteHash.get('n');
history.replaceState(null,'',location.pathname);
const tabs=[['globe','Sharing'],['devices','Devices'],['link','Links'],['clock','Activity']];
let gate=null,tab=code?'devices':'globe',grants=[],links=[],logs=[],loaded=false,healthy=false;
let timer=60,pairTimer=480,linkTimer=60,subscriptions=[],gesture=Date.now(),reloadTimer,latestUrl='',selected=new Set(),catalog=null,headline='',editing=null,pair=null,linkMode='picks',pending=false;
const bind=(id,fn)=>{if($(id))$(id).onclick=action(fn)};
const newId=()=>random(16);
const scopeOrder=['tv','movie','history','note','edit','delete','transfer'];
const defaults=['tv','movie'];
const active=()=>grants.filter(p=>usable(p,gate));
const getList=(snap)=>snap.docs.map(d=>({...d.data(),id:d.id}));
const admin=()=>get('whAdmin/controller');
const hit=()=>gesture=Date.now();
for(const k of ['pointerdown','keydown','input','touchstart'])addEventListener(k,hit,{passive:true});
function signout(){subscriptions.forEach(f=>f());$('app').replaceChildren();A.signOut(auth).catch(()=>{});location.replace(location.pathname)}
addEventListener('pagehide',()=>{subscriptions.forEach(f=>f());$('app').replaceChildren()});
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
addEventListener('offline',()=>{if(loaded)connection(false)});
addEventListener('online',()=>{if(loaded)get(gatePath).then(s=>{if(s.exists()){gate=s.data();connection(true);render()}}).catch(()=>connection(false))});
function setupLinks(){
 return `<div class="stack small"><h3>Connect Watch History</h3><p>Use the Google account that manages <b>watch-history-31e22</b>.</p><p>1. Enable <b>Google</b> and <b>Anonymous</b> in <a href="${consoleBase}authentication/providers" target="_blank" rel="noopener">Sign-in methods</a>.</p><p>2. Add <b>${esc(location.hostname)}</b> under <a href="${consoleBase}authentication/settings" target="_blank" rel="noopener">Authorized domains</a>.</p><p>3. Sign in here to prepare the rules for your account.</p></div>`;
}
function login(info=''){
 $('app').className='wrap narrow stack big';
 $('app').innerHTML=`${brand()}<section class="intro card stack big"><div class="tile">${icon('shield',30)}</div><div class="stack small"><span class="eyebrow">Owner sign-in</span><h1>${code?'Approve a device':'Control who gets in.'}</h1><p>${code?'Sign in to check the device and its pairing code.':'Share a few titles, unlock another browser, or make Watch History private from here.'}</p></div><button class="primary full" id="google">Continue with Google ${icon('forward')}</button><small>Use your Google passkey if prompted. This session clears when you close or reload the page.</small></section>${info?'<div class="notice warn">'+esc(info)+'</div>':''}
 <details class="card" ${info?'open':''}><summary>First-time setup</summary>${setupLinks()}</details><div class="wide"><a href="../">Open Watch History</a><small>Watch History only</small></div>`;
 bind('google',async()=>{try{await ownerLogin();await checkOwner()}catch(e){login(message(e))}});
}
async function checkOwner(){
 const user=auth.currentUser;
 if(!user||user.isAnonymous||!user.emailVerified)throw Error('Sign in with a verified Google account.');
 let meta;
 try{meta=await admin()}catch(e){
  if(e.code!=='permission-denied')throw e;
  let active=false;
  try{active=(await get(gatePath)).exists()}catch{}
  if(active)return login('This Google account does not own the controller.');
  return install(user);
 }
 await checkBoundary();
 const snap=await get(gatePath);
 if(!meta.exists()||!snap.exists())return initialize(user);
 if(meta.data().owner!==user.uid||snap.data().schema!==1)throw Error('The controller configuration needs review. No access has been changed.');
 gate=snap.data();start();
}
async function install(user){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(user.uid))throw Error('Unexpected Firebase account identifier.');
 const req=await fetch('./watch.rules',{cache:'no-store'});
 if(!req.ok)throw Error('Could not load Watch History rules.');
 const rules=await req.text();
 if(!rules.includes('REPLACE_WITH_YOUR_FIREBASE_UID'))throw Error('Check the rules template.');
 const filled=rules.replace('REPLACE_WITH_YOUR_FIREBASE_UID',user.uid);
 $('app').innerHTML=`<div class="wide">${brand()}<button id="exit">Sign out</button></div>
 <section class="card stack"><span class="eyebrow">One-time setup</span><h2>Protect your library</h2><p>Owner account <b>${esc(user.email)}</b></p><div class="notice warn">Access controls are inactive. Privacy is unverified until the database accepts the rules.</div>
 <p>These rules are linked to this Google account. They keep Watch History records in place and preserve the existing private title lists.</p>
 <button id="copyRules" class="primary">${icon('copy')} Copy my Firebase rules</button>
 <p>Open <a href="${consoleBase}firestore/databases/-default-/security/rules" target="_blank" rel="noopener">Firestore Rules</a> for Watch History. Keep a copy of your current rules. If this project has other collections, retain their rules. Publish the prepared rules, then return here.</p>
 <details><summary>Review prepared rules</summary><textarea id="rules" rows="9" readonly></textarea></details>
 <button id="check">${icon('refresh')} Check activation</button><small>Only the Firebase project administrator can publish these rules. Never share a password or service account key.</small></section>`;
 $('rules').value=filled;
 bind('copyRules',()=>copy(filled));bind('exit',signout);bind('check',async()=>{await checkOwner();if($('check'))notify('Waiting for the owner rules to take effect.',true)});
}
async function initialize(user){
 $('app').innerHTML=`${brand()}<div class="card stack"><span class="eyebrow">Owner verified</span><h2>Finish setup</h2><p>Your library stays private while the controller prepares title lists and viewing dates. Notes and catalogue credentials are excluded from those lists.</p><p>Connected as ${esc(user.email)}</p><button id="init" class="primary">Activate private mode</button><div role="status" id="buildStatus"></div><button id="exit">Sign out</button></div>`;
 bind('exit',signout);
 bind('init',async()=>{
  $('buildStatus').textContent='Verifying private access and browser sign-in…';
  try{await checkBoundary(true)}catch(e){$('buildStatus').textContent=message(e);throw e}
  await F.runTransaction(db,async t=>{
   const s=await t.get(doc(gatePath)),m=await t.get(doc('whAdmin/controller'));
   if(s.exists()&&s.data().enabled)throw Error('An existing policy is active. Review it before setup.');
   if(m.exists()&&m.data().owner!==user.uid)throw Error('A different owner is already configured.');
   if(!s.exists())t.set(doc(gatePath),blank());
  });
  await prepare();
  const b=F.writeBatch(db);b.set(doc('whAdmin/controller'),{owner:user.uid,ready:stamp()});event(b,'Controller activated','Public access off');await b.commit();
  await checkOwner();
 });
}
// Backfill once, with a transaction per small group so simultaneous owner edits
// cannot be overwritten by an older copy. No access to settings or note bodies.
async function prepare(){
 const snap=await F.getDocsFromServer(F.query(col(source),F.where('item.type','in',['movie','tv'])));
 if(snap.size>7500)throw Error('Large library detected. Setup paused to protect the free daily quota.');
 for(let k=0;k<snap.size;k+=50){
  $('buildStatus').textContent='Preparing '+(k+1)+'–'+Math.min(k+50,snap.size)+' of '+snap.size;
  const refs=snap.docs.slice(k,k+50).map(d=>d.ref);
  await F.runTransaction(db,async t=>{
   const rows=await Promise.all(refs.map(r=>t.get(r)));
   for(const d of rows){
    const i=d.data()?.item,view=project(i);if(!view)continue;
    t.set(doc(pathFor(i.type,'cards',d.id)),view.card);
    if(view.progress)t.set(doc(pathFor(i.type,'progress',d.id)),view.progress);
   }
  });
 }
}
function connection(ok){
 healthy=ok&&navigator.onLine;
 if($('health')){$('health').className='badge'+(healthy?'':' away');$('health').textContent=healthy?'Live':'Reconnecting'}
 if($('offline'))$('offline').hidden=healthy;
 if($('switch'))$('switch').disabled=!healthy;
 if($('panic'))$('panic').disabled=!healthy;
 if($('page'))$('page').inert=!healthy;
}
function start(){
 loaded=true;healthy=true;
 $('app').className='wrap';
 $('app').innerHTML=`<header class="wide noWrap">${brand()}<div class="row"><span id="health" class="badge">Live</span><button class="danger headerbtn" id="panic" aria-label="Lock everyone out" title="Lock everyone out">${icon('shield',18)} Lock all</button><button class="ghost logout headerbtn" id="exit" aria-label="Sign out">${icon('exit',18)}<span>Sign out</span></button></div></header>
 <nav class="tabs" aria-label="Controller">${tabs.map(([id,label])=>`<button data-tab="${id}">${icon(id)}${label}</button>`).join('')}</nav>
 <div id="offline" class="notice warn" hidden>Connection lost. Last known status only. Changes are paused until Firebase reconnects.</div>
 <main id="page"></main><footer class="wide"><div><a href="../" target="_blank" rel="noopener">Open Watch History</a><small>${esc(auth.currentUser.email)}</small></div><small>Lock all ends all guest access, including unused links.</small></footer>
 <dialog id="confirm" aria-labelledby="confirmTitle"></dialog>`;
 bind('exit',signout);bind('panic',lockdown);
 for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{if(tab!==b.dataset.tab){editing=null;tab=b.dataset.tab;render()}};
 render();
 function watch(q,cb){subscriptions.push(F.onSnapshot(q,{includeMetadataChanges:true},s=>{
  if(s.metadata.hasPendingWrites)return;
  if(s.metadata.fromCache){if(!navigator.onLine||q.path===gatePath)connection(false);return}
  cb(s);
 },e=>{connection(false);notify(message(e),true)}))}
 watch(doc(gatePath),s=>{
  if(!s.exists())return connection(false);
  const fresh=s.data(),changed=fresh.rev!==gate.rev||fresh.epoch!==gate.epoch;
  gate=fresh;connection(true);if(changed){editing=null;pair=null;latestUrl='';render()}
 });
 watch(F.query(col('whGrants'),F.orderBy('issued','desc'),F.limit(150)),s=>{grants=getList(s);sessions();activity()});
 watch(F.query(col('whInvites'),F.orderBy('issued','desc'),F.limit(100)),s=>{links=getList(s);invitations()});
 watch(F.query(col('whLog'),F.orderBy('at','desc'),F.limit(75)),s=>{logs=getList(s);activity()});
 if(code&&/^\d{6}$/.test(code))inspect(code,challenge).catch(e=>notify(message(e),true));
 clearInterval(reloadTimer);reloadTimer=setInterval(tick,1000);
}
function ask(title,body,yes,fn,risk=false){
 const d=$('confirm');d.innerHTML=`<div class="stack"><h2 id="confirmTitle">${esc(title)}</h2><p>${esc(body)}</p><div class="actions"><button id="cancel">Cancel</button><button id="yes" class="${risk?'danger':'primary'}">${esc(yes)}</button></div></div>`;
 $('cancel').onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()};bind('yes',async()=>{d.close();await fn()});d.showModal();
}
function tick(){
 if(!healthy&&navigator.onLine&&Math.floor(Date.now()/1000)%10===0) get(gatePath).then(s=>{if(s.exists()){gate=s.data();connection(true);render()}}).catch(()=>{});
 if(Date.now()-gesture>15*60000)return signout();
 if(tab==='globe'&&headline!==status())render();
 for(const b of document.querySelectorAll('[data-count]'))b.textContent=left(+b.dataset.count);
 if(pair&&pair.until<=Date.now()){pair=null;if(tab==='devices')render()}
 if(Math.floor(Date.now()/1000)%10===0){sessions();invitations()}
}
function render(){
 document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false')});
 ({globe:sharing,devices,link:linkPage,clock:historyPage})[tab]();connection(healthy);
}
function scopes(id,values,full=false){
 return `<div id="${id}">${scopeOrder.concat(full?['full']:[]).map(k=>`<label class="choice"><span>${labels[k]}${({history:'Viewing dates and episode progress',note:'Includes saved notes',edit:'Create and change shared items',delete:'Remove shared items from your library',transfer:'Show file controls for shared items',full:'Original website with all library tools, except owner settings'})[k]?'<small>'+({history:'Viewing dates and episode progress',note:'Includes saved notes',edit:'Create and change shared items',delete:'Remove shared items from your library',transfer:'Show file controls for shared items',full:'Original website with all library tools, except owner settings'})[k]+'</small>':''}</span><input type="checkbox" role="switch" value="${k}" ${values.includes(k)?'checked':''}></label>`).join('')}</div>`;
}
function scopeLogic(id){
 const list=Array.from($(id).querySelectorAll('input'));
 $(id).onchange=e=>{
  if(e.target.value==='full'&&e.target.checked)list.forEach(x=>x.checked=true);
  if(!e.target.checked)list.filter(x=>x.value==='full').forEach(x=>x.checked=false);
  if(!list.some(x=>['tv','movie'].includes(x.value)&&x.checked))list.filter(x=>x.value==='history').forEach(x=>x.checked=false);
 };
}
function readScopes(id){
 const all=Array.from($(id).querySelectorAll('input:checked')).map(el=>el.value);
 if(!all.some(k=>['tv','movie','note'].includes(k)))throw Error('Choose TV shows, movies, or Notepad.');
 if(all.includes('history')&&!all.some(k=>['tv','movie'].includes(k)))throw Error('History needs TV shows or movies.');
 return all;
}
function durations(id,value,indefinite=false){
 return `<div id="${id}" class="stack small"><div class="chips">${[[15,'15m'],[30,'30m'],[60,'1h'],[240,'4h'],[480,'8h'],[0,'Custom'],...(indefinite?[[-1,'Until off']]:[])].map(([v,t])=>`<button class="${v===value?'active':''}" data-min="${v}" aria-pressed="${v===value}">${t}</button>`).join('')}</div><label class="caption" ${value?'hidden':''}>Minutes<input type="number" inputmode="numeric" min="1" max="10080" value="90"></label></div>`;
}
function bindTime(id,fn){
 for(const b of $(id).querySelectorAll('button'))b.onclick=()=>{for(const x of $(id).querySelectorAll('button')){x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))}$(id).querySelector('label').hidden=+b.dataset.min!==0;fn(+b.dataset.min)};
}
function deadline(id,n,at=Date.now()){
 if(n===-1)return forever;
 const m=n||Number($(id).querySelector('input').value);
 if(!Number.isInteger(m)||m<1||m>10080)throw Error('Enter 1 to 10,080 minutes.');
 return at+m*60000;
}
function status(){return open(gate)?'Public':gate.enabled&&gate.start>Date.now()?'Scheduled':'Private'}
function sharing(){
 headline=status();const on=open(gate),armed=headline!=='Private';
 $('page').innerHTML=`<div class="grid"><div class="stack">
 <section class="card hero stack big" data-on="${on}"><div class="wide noWrap"><div><div class="eyebrow">${icon(on?'globe':'lock',15)} Public access</div><h1>${headline}</h1></div><button class="toggle" id="switch" role="switch" aria-label="Public access" aria-checked="${armed}"></button></div>
 <p>${on?'Anyone with the website address can open the sections below.':armed?'Sharing starts '+fmt(gate.start)+'. Switch off to cancel.':'Only you and individually approved browsers have access.'}</p>
 ${armed?`<div class="wide"><span class="num">${gate.end>=forever?'Until switched off':'Ends '+fmt(gate.end)}</span>${on?`<strong class="mint timer" data-count="${gate.end}">${left(gate.end)}</strong>`:''}</div><button class="danger full" id="stop">${on?'Turn public access off':'Cancel schedule'}</button>`:''}</section>
 <section class="card stack"><h2>${armed?'Change sharing time':'Sharing time'}</h2>${durations('publicTime',timer,true)}
 <label class="choice"><span>Schedule for later<small>One start and end time in your local time zone</small></span><input type="checkbox" role="switch" id="when"></label>
 <div id="future" class="stack small" hidden><label class="caption">Start date and time<input type="datetime-local" id="startAt"></label></div>
 <button class="primary" id="publish">${armed?'Apply time and permissions':'Turn public access on'}</button></section>
 <div class="card wide noWrap"><div><h3 id="onlineCount">Approved browsers</h3><small id="liveCount">Checking sessions…</small></div><button id="manage">Manage ${icon('forward',16)}</button></div></div>
 <section class="card stack"><div class="wide"><h2>Public permissions</h2>${icon('settings')}</div><p>${armed?'Save changes to apply them to public visitors.':'Choose what visitors get the next time you share.'}</p>${scopes('publicScopes',gate.scopes)}
 <div class="notice">Settings and controller access stay with you. Anyone who sees content can keep a copy.</div>
 <button id="save">${armed?'Save public permissions':'Save permissions'}</button></section></div>`;
 scopeLogic('publicScopes');bindTime('publicTime',v=>timer=v);
 $('when').onchange=()=>{$('future').hidden=!$('when').checked;$('publish').textContent=$('when').checked?'Schedule public access':armed?'Apply time and permissions':'Turn public access on'};
 const stop=()=>updateGate({enabled:false,start:0,end:0},'Public access off');
 bind('stop',stop);bind('switch',()=>armed?stop():publish());bind('publish',publish);
 bind('manage',()=>{tab='devices';render()});
 bind('save',()=>{
  const scopes=readScopes('publicScopes'),apply=()=>updateGate({scopes},'Public permissions saved',summary(scopes));
  if(armed)ask('Update public access?',summary(scopes)+'. Existing public sessions will close.','Save changes',apply,true);else return apply();
 });
 sessions();
}
function publish(){
 const scopes=readScopes('publicScopes'),schedule=$('when').checked,start=schedule?new Date($('startAt').value).getTime():Date.now();
 if(!Number.isFinite(start)||(schedule&&start<=Date.now()))throw Error('Choose a future start time.');
 const end=deadline('publicTime',timer,start);
 if(schedule&&end===forever)throw Error('Choose an end time for scheduled sharing.');
 const when=(schedule?'From '+fmt(start):'Starting now')+(end===forever?' until you turn it off.':' until '+fmt(end)+'.');
 ask(schedule?'Schedule public access?':'Make Watch History public?',when+' Anyone with the address gets '+summary(scopes)+'.',schedule?'Schedule':'Turn on',()=>updateGate({enabled:true,start:schedule?start:0,end,scopes},schedule?'Public sharing scheduled':'Public access on',when+' '+summary(scopes)),true);
}
async function updateGate(patch,title,detail=''){
 if(!healthy||pending)throw Error('Wait for a live connection and try again.');
 pending=true;const seen=gate.rev;
 try{
 await F.runTransaction(db,async tx=>{
  const s=await tx.get(doc(gatePath));
  if(!s.exists()||(!patch.epoch&&s.data().rev!==seen))throw Error('The policy changed on another device. Check it and retry.');
  tx.update(doc(gatePath),{...patch,rev:newId()});event(tx,title,detail);
 });
 notify(title);
 }finally{pending=false}
}
async function lockdown(){
 await updateGate({enabled:false,start:0,end:0,epoch:newId()},'All guest access locked','Public access, schedules, device approvals and one-time links revoked');
}
function devices(){
 $('page').innerHTML=`<div class="grid"><section class="card stack"><h2>${editing?'Change permissions':'Pair a browser'}</h2><div id="pairArea"></div></section><section class="card stack"><div class="wide"><h2>Active sessions</h2><span id="count" class="badge">0</span></div><div id="sessionList" class="list"></div><small>Device names come from each browser. Last seen updates while the page is connected. A locked public visitor can rejoin while sharing is on.</small></section></div>`;
 pairPanel();sessions();
}
function pairPanel(){
 const root=$('pairArea'),record=editing||pair;
 if(!record){
  root.innerHTML=`<div class="stack"><p>Open Watch History on the other device and choose <b>Pair this browser</b>. Scan its QR with your phone camera or enter its six digits.</p><label class="caption">Pairing code<input type="text" inputmode="numeric" id="pairCode" autocomplete="off" class="code" placeholder="000000" maxlength="6"></label><button class="primary" id="find">Check device ${icon('forward',18)}</button></div>`;
  bind('find',()=>inspect($('pairCode').value.trim()));
  $('pairCode').onkeydown=e=>{if(e.key==='Enter')$('find').click()};return;
 }
 const full=editing?record.kind==='pair':true;
 root.innerHTML=`<div class="stack"><div class="notice"><h3>${esc(record.label)}</h3>${editing?'Time remaining · '+left(record.end):'Match the screen check <b>'+esc(record.nonce.slice(-4).toUpperCase())+'</b> on the other browser. Code expires in <b data-count="'+record.until+'">'+left(record.until)+'</b>.'}</div>
 <label class="caption">Device name<input id="deviceName" maxlength="64"></label>
 ${editing?'':`<h3>Access duration</h3>${durations('pairTime',pairTimer)}`}
 <div><h3>Permissions</h3>${scopes('pairScopes',record.scopes||defaults,full)}</div>
 <div class="notice">This browser uses memory only. Closing or refreshing ends its local session. Full workspace grants editing and deletion.</div>
 <div class="actions"><button id="cancelPair">Cancel</button><button id="allow" class="primary">${editing?'Save changes':'Approve browser'}</button></div></div>`;
 $('deviceName').value=record.label;scopeLogic('pairScopes');if(!editing)bindTime('pairTime',v=>pairTimer=v);
 bind('cancelPair',()=>{editing=null;pair=null;pairPanel()});bind('allow',async()=>{
  const s=readScopes('pairScopes'),label=$('deviceName').value.trim();if(!label)throw Error('Enter a device name.');
  if(editing)await changeDevice(editing,{scopes:s,label},'Device updated');
  else await approve(record,s,label,deadline('pairTime',pairTimer));
  editing=null;pair=null;pairPanel();
 });
}
async function inspect(c,n){
 if(!/^\d{6}$/.test(c))throw Error('Enter all six digits.');
 const snap=await get('whPairs/'+c),r=snap.data();
 if(!r||r.epoch!==gate.epoch||r.issued.toMillis()+180000<=Date.now()||(n&&n!==r.nonce))throw Error('This code is invalid or expired. Get a new code on the other browser.');
 editing=null;pair={...r,code:c,until:r.issued.toMillis()+180000};tab='devices';render();
}
async function approve(row,scopes,label,end){
 const ref=doc('whPairs/'+row.code);
 await F.runTransaction(db,async tx=>{
  const r=(await tx.get(ref)).data(),g=(await tx.get(doc(gatePath))).data();
  if(!r||r.epoch!==g.epoch||r.uid!==row.uid||r.nonce!==row.nonce||r.issued.toMillis()+180000<=Date.now())throw Error('That pairing request expired.');
  tx.set(doc('whGrants/'+r.uid),grant({epoch:g.epoch,rev:newId(),start:0,end,scopes},'pair','',label));
  tx.delete(ref);event(tx,'Browser approved',label+' · '+summary(scopes)+' · Ends '+fmt(end));
 });notify('Browser approved');
}
async function changeDevice(p,patch,title){
 if(p.kind==='public'&&patch.scopes&&!patch.scopes.every(k=>gate.scopes.includes(k)))throw Error('Public sessions cannot exceed the public permissions.');
 const row=doc('whGrants/'+p.id);
 await F.runTransaction(db,async tx=>{
  const current=(await tx.get(row)).data(),g=(await tx.get(doc(gatePath))).data();
  if(!usable(current,g)||current.issued.toMillis()!==p.issued.toMillis())throw Error('This session has ended or changed.');
  if(patch.end&&p.kind==='public'&&patch.end>g.end)patch.end=g.end;
  tx.update(row,patch);event(tx,title,(patch.label||p.label)+(patch.scopes?' · '+summary(patch.scopes):''));
 });notify(title);
}
function sessions(){
 const all=active();
 if($('onlineCount')){$('onlineCount').textContent=all.length+' active '+(all.length===1?'session':'sessions');$('liveCount').textContent=all.filter(p=>Date.now()-p.last?.toMillis()<135000).length+' seen in the last two minutes'}
 const el=$('sessionList');if(!el)return;
 $('count').textContent=all.length;
 el.innerHTML=all.map((p,i)=>`<article class="entry"><div class="wide"><h3>${esc(p.label)}</h3><small class="mint timer" data-count="${p.end}">${left(p.end)}</small></div><small>${({public:'Public',pair:'Paired',link:'One-time link'})[p.kind]} · Last seen ${fmt(p.last.toMillis())}</small><p>${esc(summary(p.scopes))}</p>
 <div class="actions"><button id="lock${i}" class="danger">Lock</button>${(p.kind!=='public'||p.end<gate.end)?`<button id="more${i}">+1 hour</button>`:''}${!p.scopes.includes('picks')?`<button id="edit${i}">Edit</button>`:''}</div></article>`).join('')||'<p class="notice">No active sessions. Approve a browser with a pairing code or create a one-time link.</p>';
 all.forEach((p,i)=>{
  bind('lock'+i,()=>changeDevice(p,{end:0},'Browser locked'));
  bind('more'+i,()=>changeDevice(p,{end:p.end+3600000},'Session extended'));
  bind('edit'+i,()=>{editing=p;pair=null;devices();$('pairArea').scrollIntoView({behavior:'smooth',block:'nearest'})});
 });
}
function linkPage(){
 $('page').innerHTML=`<div class="grid"><section class="card stack"><h2>One-time link</h2><p>The first browser to open this link claims it. The same deadline applies before and after it opens.</p>
 <div class="chips"><button id="picks" class="${linkMode==='picks'?'active':''}">Selected titles</button><button id="custom" class="${linkMode==='custom'?'active':''}">Custom access</button></div>
 ${linkMode==='picks'?`<p>Only the selected titles and years. No watch dates, notes, or editing.</p><input id="filter" type="search" placeholder="Search your titles" aria-label="Search titles"><div class="wide"><b id="selected">${selected.size} selected</b><button class="ghost" id="clear">Clear</button></div><div id="catalog" class="selectList">Loading titles…</div>`:scopes('linkScopes',defaults)}
 <h3>Link and session duration</h3>${durations('linkTime',linkTimer)}
 <button class="primary" id="generate">${icon('link',17)} Create link</button></section>
 <div class="stack"><section class="card stack" id="result" hidden></section><section class="card stack"><h2>Unused links</h2><div class="list" id="invitations"></div><small>Manage claimed links under Devices.</small></section></div></div>`;
 for(const mode of ['picks','custom'])bind(mode,()=>{linkMode=mode;linkPage()});
 bindTime('linkTime',v=>linkTimer=v);bind('generate',generate);invitations();
 if(linkMode==='custom')return scopeLogic('linkScopes');
 $('filter').oninput=showCatalog;bind('clear',()=>{selected.clear();showCatalog()});
 if(catalog)showCatalog();
 loadCatalog().catch(e=>{if($('catalog'))$('catalog').innerText=message(e)});
}
async function loadCatalog(){
 const sets=await Promise.all(['movie','tv'].map(async type=>(await F.getDocsFromServer(col('whShelf/'+type+'/cards'))).docs.map(d=>({type,title:d.data().title,year:d.data().year,id:d.id}))));
 catalog=sets.flat().sort((a,b)=>a.title.localeCompare(b.title));
 selected=new Set([...selected].filter(id=>catalog.some(t=>t.id===id)));showCatalog();
}
function showCatalog(){
 const list=$('catalog');if(!list||!catalog)return;
 const f=$('filter').value.toLowerCase().trim();$('selected').textContent=selected.size+' selected';
 list.innerHTML=catalog.filter(i=>i.title.toLowerCase().includes(f)).map(i=>`<label class="choice"><span>${esc(i.title)}<small>${labels[i.type]} · ${esc(i.year)}</small></span><input type="checkbox" value="${esc(i.id)}" ${selected.has(i.id)?'checked':''}></label>`).join('')||'<p>No matching titles.</p>';
 list.onchange=e=>{if(e.target.checked)selected.add(e.target.value);else selected.delete(e.target.value);$('selected').textContent=selected.size+' selected'};
}
async function generate(){
 const picks=linkMode==='picks',s=picks?['picks']:readScopes('linkScopes'),start=Date.now(),end=deadline('linkTime',linkTimer,start);
 const items=picks?(catalog||[]).filter(i=>selected.has(i.id)).map(({title,year,type})=>({title,year,type})):[];
 if(picks&&(!items.length||items.length>100))throw Error('Select between 1 and 100 titles.');
 const id=random(24),descr=picks?items.length+(items.length===1?' selected title':' selected titles'):summary(s);
 const b=F.writeBatch(db);
 b.set(doc('whInvites/'+id),{issued:stamp(),start:0,end,epoch:gate.epoch,rev:newId(),scopes:s,used:'',descr});
 if(picks)b.set(doc('whPicks/'+id),{items});
 event(b,'One-time link created',descr+' · Ends '+fmt(end));await b.commit();latestUrl=id;result();
}
function result(){
 if(!$('result')||!latestUrl)return;
 const url=home+'#ticket='+latestUrl;
 $('result').hidden=false;
 $('result').innerHTML=`<h2>Ready to share</h2>${qrBox(qr,url)}<input aria-label="One-time link" id="shareUrl" readonly><button id="copyLink" class="primary">${icon('copy')} Copy one-time link</button><small>Opening the link yourself uses it.</small>`;
 $('shareUrl').value=url;$('shareUrl').onclick=e=>e.target.select();bind('copyLink',()=>copy(url));
 $('result').scrollIntoView({block:'nearest'});
}
function invitations(){
 const el=$('invitations');if(!el)return;
 const waiting=links.filter(p=>!p.used&&p.epoch===gate.epoch&&p.end>Date.now());
 if(latestUrl&&links.some(p=>p.id===latestUrl)&&!waiting.some(p=>p.id===latestUrl)){$('result').hidden=true;$('result').replaceChildren();latestUrl=''}
 el.innerHTML=waiting.map((p,i)=>`<article class="entry"><h3>${esc(p.descr)}</h3><small>Expires ${fmt(p.end)}</small><div class="actions"><button id="show${i}">Show link</button><button id="revoke${i}" class="danger">Revoke</button></div></article>`).join('')||'<p class="notice">No unused links.</p>';
 waiting.forEach((p,i)=>{
  bind('show'+i,()=>{latestUrl=p.id;result()});bind('revoke'+i,async()=>{
   await F.runTransaction(db,async tx=>{
    const ref=doc('whInvites/'+p.id),s=await tx.get(ref);if(!s.exists()||s.data().used)throw Error('Already claimed. Open Devices to lock this session.');
    tx.delete(ref);if(p.scopes.includes('picks'))tx.delete(doc('whPicks/'+p.id));event(tx,'Link revoked',p.descr);
   });if(latestUrl===p.id){latestUrl='';if($('result')){$('result').hidden=true;$('result').replaceChildren()}}notify('Link revoked');
  });
 });
}
function historyPage(){
 $('page').innerHTML=`<div class="card stack"><div class="wide"><h2>Recent activity</h2><span class="eyebrow">Access log</span></div><p>Approvals, changes, and browser sessions. Times are local to this device.</p><div id="activity"></div></div>`;
 activity();
}
function activity(){
 const el=$('activity');if(!el)return;
 const lines=grants.map(p=>({title:p.kind==='link'?'One-time link claimed':p.kind==='pair'?'Paired session':'Public session',detail:p.label+' · '+(usable(p,gate)?'Active':'Ended'),at:p.issued}));
 el.innerHTML=logs.concat(lines).sort((a,b)=>b.at.toMillis()-a.at.toMillis()).slice(0,100).map(e=>`<div class="history"><h3>${esc(e.title)}</h3><p>${esc(e.detail)}</p><small>${fmt(e.at.toMillis())}</small></div>`).join('')||'<p>No activity yet.</p>';
}
login();
