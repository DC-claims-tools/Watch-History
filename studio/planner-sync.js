/* Optional private cloud sync. Disabled on every browser until explicit consent. */
window.PlannerCloud=(()=>{
"use strict";
const S=window.Studio,R=window.PlannerReminders,Q=window.PlannerRepeat,M=window.PlannerSyncModel;
const {e,attr,btn,pill,panel,empty,section,say}=S;
const PREF="life-planner-cloud-opt-in-v1";
let enabled="",busy=false,status="Synchronization is off on this device.",timer=null,interval=null,conflicts=[],issues=[],storage=null,lastSync="",epoch="",generation=0,changedWhileBusy=false;
try{enabled=localStorage.getItem(PREF)||""}catch(_){}
const state=()=>S.data.syncState||{};
const active=()=>!!enabled&&!!S.remembering&&enabled===R.connectionId&&state().scope===enabled;
const project=x=>{if(!x)return null;return M.project(x,Q)};
const json=x=>M.canonical(x);
const baseMap=()=>new Map((Array.isArray(state().baseline)?state().baseline:[]).map(x=>[x.id,x]));
const setBase=(map,id,remote)=>{if(remote)map.set(id,{id,version:remote.version,json:json(remote.task)});else map.delete(id)};
function safeRender(){const a=document.activeElement;if(a?.closest?.("form")||a?.matches?.("input,textarea,select,[contenteditable]")||S.$("#dialog")?.open)return;S.render()}
function stop(reason){enabled="";generation++;try{localStorage.removeItem(PREF)}catch(_){}if(timer!==null){clearTimeout(timer);timer=null}conflicts=[];issues=[];status=reason;changedWhileBusy=false}
function beforeReset(){if(busy){say("A cloud request is in progress. Try again after it finishes.");return false}if(active()&&!confirm("Turn off cloud sync on this device first? Cloud copies and scheduled emails will remain unchanged."))return false;stop("Synchronization is off on this device.");if(S.data)S.data.syncState={};return true}
function connectionChanged(){stop("Connection changed. Enable cloud sync again explicitly.");if(S.data){S.data.syncState={};S.save(false)}}
function changed(){if(!active())return;if(busy){changedWhileBusy=true;return}if(timer!==null)clearTimeout(timer);timer=setTimeout(()=>{timer=null;void tick()},1100)}
function currentMap(){
 const map=new Map(),errors=[];
 for(const x of S.data.tasks){if(map.has(x.id)){errors.push({id:x.id,error:"Duplicate local identifier. Export a backup and resolve the duplicate."});map.get(x.id).invalid=true;continue}try{const task=project(x);map.set(x.id,{row:x,task,json:json(task)})}catch(err){map.set(x.id,{row:x,invalid:true});errors.push({id:x.id,error:x.title+": "+err.message})}}
 return {map,errors}
}
function archive(row,reason){if(!row)return;S.data.syncRecovery.push({id:S.uid(),savedAt:Date.now(),reason,task:JSON.parse(JSON.stringify(row))})}
function applyRemote(id,remote,archiveOld=false){
 const prev=S.data.tasks.find(x=>x.id===id),task=remote?.task||null;
 if(!task){if(prev){archive(prev,"Cloud deletion");S.data.tasks=S.data.tasks.filter(x=>x.id!==id)}return}
 if(archiveOld&&prev)archive(prev,"Cloud conflict resolution");
 const next={...prev,...task,notes:prev?.notes||"",location:prev?.location||"",shareLocation:prev?.shareLocation||"No",calendarStatus:prev?.calendarStatus||"none"};
 if(prev&&["confirmed","opened","changed"].includes(prev.calendarStatus)&&["title","date","time","duration","zone"].some(k=>prev[k]!==next[k]))next.calendarStatus="changed";
 if(prev&&json(project(prev))!==json(task)){delete next.reminderEvent;delete next.reminderError;next.reminderStatus="pending"}
 if(prev)S.data.tasks=S.data.tasks.map(x=>x.id===id?next:x);else S.data.tasks.push(next);
}
function persist(map,remoteEpoch){
 S.data.syncState={...state(),scope:enabled,epoch:remoteEpoch,baseline:[...map.values()],importIds:(state().importIds||[]).filter(id=>!map.has(id))};
 if(!S.save(false)){stop("Local saving failed. Synchronization paused to protect your data. Export a JSON backup.");throw Error(status)}
}
function planMerge(local,base,remote,importIds){
 const writes=[],pulls=[],conf=[];
 const ids=new Set([...local.keys(),...base.keys(),...remote.keys()]);
 for(const id of ids){
  const a=local.get(id);if(a?.invalid)continue;
  const b=base.get(id),z=remote.get(id),lj=a?.json??null,rj=z?json(z.task):null,bj=b?.json??null;
  if(lj===rj){pulls.push({id,remote:z||null,apply:false});continue}
  const collision=()=>conf.push({id,local:a?.task||null,remote:z||null});
  if(!b){
   if(a&&z)collision();else if(a)writes.push({id,expected:null,task:a.task,importOnly:importIds.includes(id)});
   else if(z)pulls.push({id,remote:z,apply:true});
  }else{
   if(!z){collision();continue}
   const lc=lj!==bj,rc=z.version!==b.version||rj!==bj;
   if(lc&&rc)collision();else if(lc)writes.push({id,expected:z.version,task:a?.task||null,importOnly:false});else if(rc)pulls.push({id,remote:z,apply:true});
  }
 }
 return {writes,pulls,conf}
}
async function getRemote(){
 const res=await R.planRequest("plannerRead",{});
 if(!Array.isArray(res.entries)||typeof res.epoch!=="string")throw Error("Update your Apps Script to the new cloud-sync version and deploy it.");
 const map=new Map();for(const x of res.entries){if(!M.idOK(x.id)||typeof x.version!=="string"||!Object.hasOwn(x,"task")||map.has(x.id))throw Error("Invalid cloud records. No local data was replaced.");const task=x.task===null?null:project(x.task);if(task&&task.id!==x.id)throw Error("Mismatched cloud identifier.");map.set(x.id,{...x,task})}
 return {...res,map}
}
function verifyEpoch(value){
 if(state().epoch&&state().epoch!==value){stop("Cloud copies were reset elsewhere. Synchronization is off; enable it explicitly to merge again.");throw Error(status)}
 epoch=value
}
async function writeBatch(ops,map,gen){
 let changedAny=false;
 for(let i=0;i<ops.length;i+=10){
  if(gen!==generation||!active())break;
  const batch=ops.slice(i,i+10),res=await R.planRequest("plannerWrite",{epoch,ops:batch});
  if(gen!==generation||!active())return changedAny;
  if(!Array.isArray(res.results))throw Error("Invalid cloud acknowledgement.");
  storage=res.storage||storage;
  for(const op of batch){
   const v=res.results.find(x=>x.id===op.id),a=currentMap().map.get(op.id);
   if(v?.state==="saved"){
    const remote=v.entry;
    if(remote){
     if(remote.task!==null)remote.task=project(remote.task);
     const unchanged=!a?.invalid&&(a?.json??null)===json(op.task);
     if(unchanged&&json(remote.task)!==json(op.task)){applyRemote(op.id,remote,true);changedAny=true}
     // If an edit happened during the request and the server also changed
     // the accepted version, retain a three-way base for explicit review.
     if(!unchanged&&json(remote.task)!==json(op.task))map.set(op.id,{id:op.id,version:remote.version,json:json(op.task)});
     else setBase(map,op.id,remote);
     if(remote.warning)issues.push({id:op.id,error:remote.warning});
    }else setBase(map,op.id,null);
    changedAny=true;
   }else if(v?.state==="conflict"){conflicts=conflicts.filter(x=>x.id!==op.id);conflicts.push({id:op.id,local:a?.task||null,remote:v.entry||null})}
   else issues.push({id:op.id,error:String(v?.error||"Cloud write was not confirmed. Local changes are retained.")});
  }
  persist(map,epoch)
 }
 return changedAny
}
async function tick(force=false){
 if(!active())return;if(busy){changedWhileBusy=true;return}
 if(R.syncBusy||R.pending){status="Waiting for existing email-reminder operations to finish. Resolve pending changes in Email reminders.";if(force)safeRender();return}
 busy=true;changedWhileBusy=false;const gen=generation;let any=false;
 try{
  const remote=await getRemote();if(gen!==generation||!active())return;
  verifyEpoch(remote.epoch);storage=remote.storage;
  const local=currentMap();issues=local.errors.slice();
  for(const z of remote.entries)if(z.warning)issues.push({id:z.id,error:z.warning});
  const base=baseMap(),merge=planMerge(local.map,base,remote.map,state().importIds||[]);
  conflicts=merge.conf;
  for(const v of merge.pulls){if(v.apply){applyRemote(v.id,v.remote);any=true}setBase(base,v.id,v.remote)}
  persist(base,epoch);
  if(merge.writes.length)any=(await writeBatch(merge.writes,base,gen))||any;
  if(gen!==generation||!active())return;
  lastSync=new Date().toLocaleString();
  status=conflicts.length?conflicts.length+" item(s) need your review. Other items synchronized.":issues.length?issues.length+" issue(s) need attention; your local data is retained.":"Synchronized. Changes are checked automatically while this page is open.";
  if(any&&!conflicts.length&&!issues.length)await R.refreshCloud(true);
 }catch(err){status=err.message||"Cloud sync failed. Local records are retained."}
 finally{busy=false;if(gen===generation){if(any||force||S.tab==="cloud")safeRender();if(changedWhileBusy&&active())changed()}}
}
async function enable(){
 if(busy)return;
 if(!R.connected){say("Connect the existing Google reminder service first.");S.go("reminders");return}
 if(!S.remembering){say("Enable Remember my data on this device in Data & privacy first.");return}
 if(R.pending||R.syncBusy){say("Resolve pending reminder changes before enabling cloud sync.");return}
 if(!confirm("Enable optional cloud sync on this trusted device? Task titles, dates, times, categories, priorities, completion, recurrence and reminder preferences will be stored in your private Google script. Notes, locations, journal and credentials are excluded. Existing local records will be merged, not replaced. Other devices using the same connection key can access these records."))return;
 busy=true;try{
  const remote=await getRemote();if(!R.connected||!S.remembering)throw Error("Connection or local saving changed.");
  enabled=R.connectionId;S.data.syncState={scope:enabled,epoch:remote.epoch,baseline:[],importIds:S.data.tasks.map(x=>x.id)};
  if(!S.save(false))throw Error("Local saving failed. Cloud sync was not enabled.");
  localStorage.setItem(PREF,enabled);status="Cloud sync enabled. Merging records...";storage=remote.storage;
 }catch(err){stop(err.message);say(status)}
 finally{busy=false;safeRender()}
 if(active())await tick(true)
}
async function resolve(id,choice){
 if(!active()||busy)return;const conflict=conflicts.find(x=>x.id===id);if(!conflict)return;
 if(!confirm(choice==="cloud"?"Use the cloud version for this item? Your current local copy will be kept in local recovery.":"Keep this device's version for this item? This replaces the current cloud version only if it has not changed again."))return;
 busy=true;const gen=generation;
 try{
  const remote=await getRemote();if(gen!==generation||!active())return;verifyEpoch(remote.epoch);
  const latest=remote.map.get(id)||null,base=baseMap();
  if((latest?.version||null)!==(conflict.remote?.version||null)){status="Cloud item changed again. Review the updated conflict.";return}
  if(choice==="cloud"){applyRemote(id,latest,true);setBase(base,id,latest);persist(base,epoch)}
  else{
   const current=currentMap().map.get(id);if(current?.invalid)throw Error("Edit the invalid local record first.");
   const op={id,expected:latest?.version||null,task:current?.task||null,importOnly:false};
   await writeBatch([op],base,gen)
  }
  status="Conflict reviewed.";conflicts=conflicts.filter(x=>x.id!==id)
 }catch(err){status=err.message}
 finally{busy=false;safeRender();if(active())void tick(true)}
}
async function erase(){
 if(busy||!R.connected)return;
 if(!confirm("Delete ONLY the synchronized planner copies from your private script? Local records and existing email reminder schedules stay unchanged. Other devices must re-enable synchronization before uploading again."))return;
 busy=true;const gen=generation;
 try{
  const remote=await getRemote();if(gen!==generation)return;
  await R.planRequest("plannerErase",{epoch:remote.epoch,confirm:"erase-planner-copies"});
  stop("Cloud planner copies deleted. Local data and reminder schedules are unchanged.");S.data.syncState={};S.save(false);storage=null;lastSync=""
 }catch(err){status=err.message}
 finally{busy=false;safeRender()}
}
function describe(t){return t?'<strong>'+e(t.title)+'</strong><p class="small">'+e(t.date+(t.time?" · "+t.time:" · All day"))+' · '+e(t.status)+' · '+e(t.priority)+'<br>'+e(t.category)+(t.recurrence?' · Recurring':"")+'</p>':'<p class="small">Deleted / not present</p>'}
function panelView(){
 const enabledNow=active(),ready=!!R.connected&&!!S.remembering;
 const controls='<div class="row">'+pill(enabledNow?"Enabled on this device":"Off on this device",enabledNow?"good":"")+ (busy?pill("Sync request in progress","warn"):"")+'</div><div class="life-cloud-status section"><p>'+e(status)+'</p>'+(lastSync?'<p class="small">Last successful check: '+e(lastSync)+'</p>':"")+'</div><div class="actions">'+(enabledNow?btn("Sync now","cloud-now","","primary")+btn("Turn off on this device","cloud-off"):ready?btn("Enable cloud sync","cloud-enable","","primary"):"")+(!R.connected?btn("Connect email reminder service","tab",'data-tab="reminders"'):"")+(!S.remembering?btn("Data & privacy","privacy"):"")+'</div>';
 return '<div class="life-cloud-grid">'+panel("Cross-device synchronization",controls+'<p class="small section">Uses your existing Google Apps Script and private connection key. Enable separately on each trusted device. Automatically checks every two minutes while visible, after changes and when returning to the page. No browser sign-in or new service is required.</p><p class="small">Cloud copies contain task titles, schedule, categories, priority, status, recurrence and reminder preferences only. Notes, locations, journal, connection key and backups are not sent. The same connection key grants access to cloud records; do not share it. Google script editors can access script properties. Data is not end-to-end encrypted.</p><p class="small">First import does not create or duplicate email reminders. Later accepted scheduling edits use the existing reminder service. Turning sync off, restoring backups or clearing local data does not cancel reminders or delete cloud copies.</p>')+panel("Storage and privacy",'<p class="small">Cloud data uses a separate, limited part of your existing script storage. Keep JSON backups for long-term retention. Deleted IDs are retained as small markers to prevent stale devices from restoring them.</p>'+(storage?'<p><strong>'+e((storage.bytes/1024).toFixed(1))+' KB</strong> / '+e((storage.limit/1024).toFixed(0))+' KB planner budget</p><p class="small">'+e(storage.count)+' / '+e(storage.maxRecords)+' records including deletion markers</p>':'<p class="small">Storage usage appears after a successful cloud check.</p>')+'<div class="actions">'+btn("Export local JSON backup","export")+(R.connected?btn("Delete cloud planner copies","cloud-erase","","danger"):"")+'</div><p class="small section">Deleting cloud copies stops stale devices from automatically republishing them; your existing email reminders are managed separately.</p>')+'</div>'+section(panel("Conflicts requiring review",conflicts.length?'<div class="stack">'+conflicts.map(x=>'<article class="life-record life-cloud-conflict"><strong>Choose which version to keep</strong><div class="life-cloud-grid section"><div class="life-cloud-version"><span class="small">This device</span>'+describe(x.local)+'</div><div class="life-cloud-version"><span class="small">Cloud version</span>'+describe(x.remote?.task)+'</div></div><div class="actions">'+btn("Keep this device","cloud-keep",attr("data-id",x.id),"primary")+btn("Use cloud version","cloud-use",attr("data-id",x.id))+'</div></article>').join("")+'</div>':empty("No unresolved conflicts.")))+section(panel("Synchronization issues",issues.length?issues.map(x=>'<p class="small">'+e(x.error)+'</p>').join(""):empty("No synchronization issues.")))+section(panel("Local recovery",S.data.syncRecovery.length?'<div class="stack">'+S.data.syncRecovery.map(x=>'<article class="life-record"><strong>'+e(x.task?.title||"Recovered item")+'</strong><p class="small">'+e(x.reason)+' · '+e(new Date(x.savedAt).toLocaleString())+'</p><div class="actions">'+btn("Restore as new item","cloud-recover",attr("data-id",x.id))+btn("Remove recovery copy","cloud-forget",attr("data-id",x.id),"danger")+'</div></article>').join("")+'</div>':empty("No local recovery copies.")))
}
async function action(a,b){
 if(busy){say("A cloud request is in progress.");return}
 if(a==="cloud-enable")return enable();
 if(a==="cloud-now")return tick(true);
 if(a==="cloud-off"){if(confirm("Turn off synchronization on this device? Local and cloud records remain intact. Unsynchronized edits will stay local; review email reminders separately.")){stop("Synchronization is off on this device.");safeRender()}return}
 if(a==="cloud-erase")return erase();
 if(a==="cloud-keep")return resolve(b.dataset.id,"local");
 if(a==="cloud-use")return resolve(b.dataset.id,"cloud");
 if(a==="cloud-recover"){const x=S.data.syncRecovery.find(x=>x.id===b.dataset.id);if(x&&confirm("Restore as a new item with email reminders off, to avoid duplicate emails?")){const task={...x.task,id:S.uid(),emailReminders:"No",calendarStatus:"none"};for(const k of ["reminderRevision","reminderStatus","reminderEvent","reminderError","occurrenceRemote"])delete task[k];S.data.tasks.push(task);S.data.syncRecovery=S.data.syncRecovery.filter(y=>y.id!==x.id);S.save();S.render()}return}
 if(a==="cloud-forget"&&confirm("Permanently remove this local recovery copy?")){S.data.syncRecovery=S.data.syncRecovery.filter(x=>x.id!==b.dataset.id);S.save();S.render()}
}
function start(){
 if(enabled&&!active())stop("Cloud sync is off. Enable again after connecting and restoring local saving.");
 if(active())void tick();
 interval=setInterval(()=>{if(active()&&document.visibilityState!=="hidden")void tick()},120000);
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="hidden"&&active())void tick()});
 window.addEventListener("online",()=>{if(active())void tick()});
 window.addEventListener("focus",()=>{if(active())void tick()});
}
return {get active(){return active()},get inFlight(){return busy},project,changed,beforeReset,connectionChanged,action,panel:panelView,start,mergeForTest:planMerge};
})();
