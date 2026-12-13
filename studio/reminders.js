
window.PlannerReminders=(()=>{
"use strict";
const Q=window.PlannerRepeat,S=window.Studio,{$,e,attr,btn,pill,panel,empty,section,say,save,render,today}=S;
const KEY="personal-planner-reminder-connection-v1", OFFSETS=[24,12,4,2,1];
let cfg=null,verified=false,busy=false,message="",cloud=null,runId=0,advanced=false;
function endpoint(s){
 let u=new URL(String(s||"").trim());
 if(u.protocol!=="https:"||u.hostname!=="script.google.com"||u.port||u.username||u.password||u.search||u.hash||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname))throw Error("Paste the deployed Apps Script web app URL ending in /exec.");
 return u.href;
}
function key(s){let t=String(s||"").trim();if(!/^[a-fA-F0-9]{64}$/.test(t))throw Error("Paste the 64-character private connection key from your script execution log.");return t}
try{let stored=localStorage.getItem(KEY);if(stored){let v=JSON.parse(stored);cfg={url:endpoint(v.url),token:key(v.token),remember:true}}}catch(err){cfg=null}
function setCfg(c){if(cfg?.url!==c?.url)window.PlannerCloud?.connectionChanged();cfg=c;verified=false;advanced=false;cloud=null;runId++;try{if(c?.remember)localStorage.setItem(KEY,JSON.stringify({url:c.url,token:c.token}));else localStorage.removeItem(KEY)}catch(err){message="Connection is available only in this session; browser storage was unavailable."}}
function queue(){if(!Array.isArray(S.data.reminderQueue))S.data.reminderQueue=[];return S.data.reminderQueue}
function local(id){return S.data.tasks.find(r=>r.id===id)}
function validTimed(r){return !!r?.time&&Number.isFinite(Date.parse(r.startAt))}
function desired(r){return validTimed(r)&&(!!r.recurrence||Date.parse(r.startAt)>Date.now())&&r.status!=="Done"&&r.emailReminders!=="No"}
const known=r=>!!r?.reminderRevision||queue().some(x=>x.id===r?.id);
function enqueue(r,kind,remoteRev=0,reopen=false){
 const old=queue().find(x=>x.id===r.id),rev=Math.max(Date.now(),Number(r.reminderRevision||0)+1,Number(old?.revision||0)+1,Number(remoteRev||0)+1);
 const op={id:String(r.id),opId:S.uid(),revision:rev,kind};
 if(kind==="upsert"){op.title=String(r.title||"").trim();op.startAt=r.startAt;op.zone=r.zone||"UTC";op.minutes=Q.minutes(r.reminderMinutes);if(r.recurrence){op.recurrence=r.recurrence;op.date=r.date;op.time=r.time;op.paused=!!r.paused}if(reopen){op.reopen=true;op.reopenRevision=r.reminderRevision}}
 S.data.reminderQueue=queue().filter(x=>x.id!==r.id&&!(kind==="cancel"&&r.recurrence&&x.seriesId===r.id));S.data.reminderQueue.push(op);
 let rec=local(r.id);if(rec){rec.reminderRevision=rev;rec.reminderStatus="pending";delete rec.reminderError;delete rec.reminderEvent}
 save();
}
function onSaved(r,old){
 if(window.PlannerCloud?.active){try{if(!old||window.PlannerSyncModel.schedule(window.PlannerCloud.project(r))!==window.PlannerSyncModel.schedule(window.PlannerCloud.project(old))){r.reminderStatus="pending";delete r.reminderError}}catch(_){r.reminderStatus="error";r.reminderError="Item saved locally; review Cloud sync for validation issues."}window.PlannerCloud.changed();return}
 // Existing unconnected appointments stay private unless explicitly synchronized.
 if(desired(r)){
  if(cfg||known(old)||known(r)){enqueue(r,"upsert",0,old?.status==="Done"&&old?.reminderStatus==="completed");if(cfg)void flush()}
 }else if(known(old)||known(r)){enqueue(r,"cancel");if(cfg)void flush()}
}
function onDelete(r){if(window.PlannerCloud?.active){window.PlannerCloud.changed();return}if(known(r)){enqueue(r,"cancel");if(cfg)void flush()}}
function enqueueOccurrence(seriesId,date,state){
 const id=Q.id(seriesId,date),old=queue().find(x=>x.id===id),rev=Math.max(Date.now(),Number(old?.revision||0)+1);
 S.data.reminderQueue=queue().filter(x=>x.id!==id);
 S.data.reminderQueue.push({id,seriesId,date,opId:S.uid(),revision:rev,kind:"occurrence",occurrenceState:state});save()
}
function onOccurrence(master,r,state){
 if(window.PlannerCloud?.active){window.PlannerCloud.changed();return}
 if(master.emailReminders==="No"||(!cfg&&!known(master)))return;
 if(!known(master)&&cfg)enqueue(master,"upsert");
 enqueueOccurrence(master.id,r.date,state);if(cfg)void flush()
}
function applyOccurrenceRemote(remote){
 const master=local(remote?.seriesId);if(!master?.recurrence||!Q.validDate(remote.date))return;
 master.occurrenceStates=master.occurrenceStates||{};master.occurrenceRemote=master.occurrenceRemote||{};
 if(!window.PlannerCloud?.active){if(remote.completed)master.occurrenceStates[remote.date]="done";else if(remote.skipped)master.occurrenceStates[remote.date]="skip";else delete master.occurrenceStates[remote.date];}
 master.occurrenceRemote[remote.date]=remote;
}
const reminderLabel=x=>Q.label(Number.isInteger(x.minutes)?x.minutes:Math.round(Number(x.hours)*60));
async function api(action,extra={},connection=cfg){
 if(!connection)throw Error("Connect your personal reminder service first.");
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),25000);
 try {
  const res=await fetch(connection.url,{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify({action,token:connection.token,...extra}),credentials:"omit",redirect:"follow",referrerPolicy:"no-referrer",signal:ctrl.signal});
  if(!res.ok)throw Error("Google returned HTTP "+res.status+". Check your web app deployment and access setting.");
  let payload;try{payload=await res.json()}catch(err){throw Error("Google did not return the expected response. Check that you deployed the supplied script as a web app.")}
  if(!payload||payload.ok!==true)throw Error(payload?.error||"The reminder service rejected the request.");
  return payload;
 }catch(err){if(err.name==="AbortError")throw Error("Google did not respond in time. The request may have been received; retrying sync is safe.");if(err instanceof TypeError)throw Error("The browser could not reach or read the Google service. Check the /exec URL, deployment access, internet connection and browser cross-origin restrictions. No delivery has been confirmed.");throw err}
 finally{clearTimeout(timeout)}
}
function display(text){message=text;try{render()}catch(err){say(text)}}
function verifyVersion(p){if(p.service!=="personal-planner-reminders"||!p.installed)throw Error("Wrong or uninstalled reminder service.");if(p.version!==2||p.completion!==true||p.customReminders!==true||p.recurrence!==true)throw Error("Update your Apps Script to v4 before synchronizing. Copy the complete script, replace Code.gs, save, then deploy a new version. Your existing key and recipient are retained.")}
async function ping(){const payload=await api("ping");verifyVersion(payload);advanced=payload.advancedReminders===true;verified=true;return payload}
function applyRemote(r,event,state,revision){if(!r)return;r.reminderStatus=state;r.reminderRevision=event?.revision??revision;r.reminderEvent=event||null;delete r.reminderError;if(event?.series)r.paused=!!event.paused;if(state==="completed"&&!window.PlannerCloud?.active){r.status="Done";}}

async function flush(){
 if(!cfg||busy||!queue().length)return;
 busy=true;const generation=runId;message="Synchronizing pending reminders...";
 try {
  if(!verified)await ping();
  let processed=new Set(),failures=0;
  while(generation===runId){
   const batch=queue().filter(x=>!processed.has(x.opId)).sort((a,b)=>Number(a.kind==="occurrence")-Number(b.kind==="occurrence")).slice(0,25);if(!batch.length)break;
   batch.forEach(op=>processed.add(op.opId));
   const res=await api("sync",{ops:batch});
   if(generation!==runId)return;
   if(!Array.isArray(res.results))throw Error("Invalid synchronization response.");
   for(const op of batch){
    const result=res.results.find(x=>x.id===op.id&&x.opId===op.opId),current=queue().find(x=>x.id===op.id);
    if(!current||current.opId!==op.opId)continue;
    let r=local(op.id);
    if(result&&["scheduled","cancelled","completed"].includes(result.state)){
     S.data.reminderQueue=queue().filter(x=>x.opId!==op.opId);
     if(op.kind==="occurrence")applyOccurrenceRemote(result.event);else if(r)applyRemote(r,result.event,result.state,op.revision)
    }else{
     failures++;
     if(op.kind==="occurrence"){const master=local(op.seriesId);if(master)master.reminderError=String(result?.error||"Occurrence sync needs attention. Retry pending changes.")}
     if(r){r.reminderStatus="error";r.reminderError=result?.state==="conflict"?"A newer cloud version exists. Use the cloud schedule to review it.":String(result?.error||"No confirmation from Google. Retry sync.")}
    }
   }
   save();
  }
  cloud=null;message=queue().length?queue().length+" change(s) still pending. Review errors and retry.":"All pending reminder changes were acknowledged by Google.";
  if(failures)message+=" "+failures+" operation(s) need attention.";
 }catch(err){verified=false;message=err.message+" Pending changes have been kept.";save()}
 finally{busy=false;if(generation===runId){render();say(message)}}
}
async function connect(v){
 if(busy||window.PlannerCloud?.inFlight){say("A synchronization request is in progress.");return}let url,token;
 try{url=endpoint(v.url);token=key(v.token)}catch(err){display(err.message);return}
 if(!confirm("Connect this planner to your personal Apps Script deployment? Timed appointments saved after connecting will send only the title, start time, time zone, recurrence rule, reminder preferences and event identifier to your private reminder service. No notes or location are sent."))return;
 busy=true;let temp={url,token,remember:v.remember==="yes"};
 try{
  const p=await api("ping",{},temp);
  verifyVersion(p);
  setCfg(temp);advanced=p.advancedReminders===true;verified=true;message="Connection verified. Save a timed appointment to schedule reminders, or synchronize existing items below.";
 }catch(err){message=err.message}
 finally{busy=false;render();say(message)}
 if(verified&&queue().length)await flush()
}
async function refreshCloud(quiet=false){
 if(!cfg||busy)return;
 busy=true;try{if(!verified)await ping();const p=await api("list");if(!Array.isArray(p.events))throw Error("Invalid cloud schedule response.");cloud=p;advanced=p.advancedReminders===true;for(const remote of p.events){if(remote.seriesId){if(!queue().some(op=>op.id===remote.id||op.id===remote.seriesId))applyOccurrenceRemote(remote);continue}const r=local(remote.id);if(r&&!queue().some(op=>op.id===r.id)&&Date.parse(r.startAt)===Date.parse(remote.startAt)&&Number(r.reminderRevision||0)<=remote.revision){applyRemote(r,remote,remote.completed?"completed":"scheduled",remote.revision)}}save();message="Cloud schedule retrieved."}catch(err){message=err.message;verified=false}
 finally{busy=false;if(!quiet){render();say(message)}}
}
async function testMail(){
 if(!cfg||busy)return;
 if(!confirm("Send one test email to the configured recipient?"))return;
 busy=true;try{if(!verified)await ping();const p=await api("test");if(p.sent!==true)throw Error("The email send was not confirmed.");message="Google accepted the test email. Check your inbox and spam folder."}catch(err){message=err.message}
 finally{busy=false;render();say(message)}
}
function copyCode(){
 return fetch("./reminder-service.txt",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Could not open the script.");return r.text()}).then(async text=>{await navigator.clipboard.writeText(text);say("Apps Script code copied. Paste it into Code.gs.")}).catch(()=>say("Use View script code to open and copy the entire file manually."))
}
const stateLabel=s=>({pending:"Scheduled",sent:"Sent by Google",skipped:"Skipped — already due when saved",missed:"Missed",cancelled:"Cancelled",stopped:"Stopped — completed"})[s]||String(s||"Unknown");
function eventStatus(r){
 if(!r?.time)return "";
 let s=r.reminderStatus,off=r.emailReminders==="No"||r.status==="Done"||r.status==="Skipped",pending=queue().some(x=>x.id===r.id||x.id===r.seriesId);
 if(pending)return pill(s==="error"?"Sync needs attention":"Pending Google sync","warn");
 if(s==="completed")return pill("Completed — emails stopped","good");
 if(s==="scheduled"&&!off)return pill(r.paused?"Series paused in Apps Script":r.recurrence?"Recurring series scheduled":r.seriesId?"Series scheduled in Apps Script":"Scheduled in Apps Script","good");
 if(s==="cancelled"||off)return pill("Email reminders off");
 if(!cfg)return pill("Connect reminder service","warn");
 if(!desired(r))return pill("Not scheduled");
 return pill("Not yet synchronized","warn")
}
function appointment(r){
 let rs=["scheduled","completed"].includes(r.reminderStatus)?r.reminderEvent?.reminders:null,rows=Array.isArray(rs)?rs:[];
 return '<div class="life-service-status"><div class="row between">'+eventStatus(r)+(r.reminderError?'<span class="small">'+e(r.reminderError)+'</span>':"")+'</div>'+
 (rows.length?'<div class="life-server-states">'+rows.map(x=>'<div><span class="small">'+e(reminderLabel(x))+'</span> <strong>'+e(stateLabel(x.state))+'</strong></div>').join("")+'</div>':"")+
 '<div class="actions">'+(cfg&&!r.seriesId&&desired(r)?btn(r.recurrence?"Sync this series":"Sync this appointment","gas-sync-one",attr("data-id",r.id),"primary"):"")+btn("Email reminder settings","tab",'data-tab="reminders"')+'</div></div>'
}
function cloudPanel(){
 if(!cloud)return panel("Cloud reminder schedule",''+btn("Refresh cloud schedule","gas-refresh","","primary"));
 const events=cloud.events;
 return panel("Cloud reminder schedule",'<div class="row between"><div><span class="small">Last scheduler check: '+e(cloud.lastRun?new Date(cloud.lastRun).toLocaleString():"Not recorded yet")+'</span><p class="small">Remaining planner email budget (estimate): '+e(cloud.quota)+'</p></div>'+btn("Refresh","gas-refresh")+'</div>'+
 (events.length?'<div class="stack">'+events.map(r=>'<div class="life-record"><div class="row between"><div><strong>'+e(r.title)+'</strong><div class="small">'+e(r.series?(Q.description(r.recurrence)+(r.paused?" · Paused":" · Active")+" · "+r.time):r.startAt)+" · "+e(r.zone)+'</div></div>'+(r.completed?pill("Completed — emails stopped","good"):r.skipped?pill("Skipped — emails stopped","good"):btn(r.series?"Cancel entire series":r.seriesId?"Skip occurrence":"Cancel cloud reminders","gas-cancel-remote",attr("data-id",r.id),"danger"))+'</div><div class="life-server-states">'+(Array.isArray(r.reminders)?r.reminders.map(x=>'<div><span class="small">'+e(reminderLabel(x))+'</span> <strong>'+e(stateLabel(x.state))+'</strong></div>').join(""):"")+'</div></div>').join("")+'</div>':empty("No appointments are currently stored in this reminder service.")))
}
function digestPanel(){
 if(!cfg)return panel("Advanced email reminders",empty("Connect your existing reminder service first."));
 if(!advanced)return panel("Advanced email reminders",'<p class="small">Update your existing script to v5 to enable email snooze links and daily summaries. Copy the complete script below, replace Code.gs, save and deploy a new version. Your existing connection remains valid.</p>'+btn("Refresh cloud schedule","gas-refresh"));
 const d=cloud?.digestSettings;
 if(!d)return panel("Advanced email reminders",'<p>Refresh the cloud schedule to load your current email preferences.</p>'+btn("Refresh cloud schedule","gas-refresh"));
 const localZone=Intl.DateTimeFormat().resolvedOptions().timeZone||"America/Moncton";
 return panel("Advanced email reminders",'<p class="muted">Every new reminder email offers a private Snooze link for an extra email in 15, 30 or 60 minutes. Confirming a snooze does not change other scheduled reminders. Completing the item cancels any pending snooze.</p><form data-form="gas-digest"><div class="fields"><label class="field"><span>Daily agenda</span><select name="agenda"><option value="no"'+(!d.agenda?' selected':'')+'>Off</option><option value="yes"'+(d.agenda?' selected':'')+'>On</option></select></label><label class="field"><span>Agenda time</span><input name="agendaTime" type="time" required'+attr("value",d.agendaTime||"07:00")+'></label><label class="field"><span>Unfinished-items summary</span><select name="summary"><option value="no"'+(!d.summary?' selected':'')+'>Off</option><option value="yes"'+(d.summary?' selected':'')+'>On</option></select></label><label class="field"><span>Summary time</span><input name="summaryTime" type="time" required'+attr("value",d.summaryTime||"20:00")+'></label><label class="field"><span>Time zone (IANA)</span><input name="zone" required'+attr("value",d.zone||localZone)+' placeholder="America/Moncton"></label></div><p class="small section">Both daily emails are off until you enable them. They include only already-synchronized timed items. The evening summary can include retained overdue items from the past seven days. Local-only tasks and journal entries are never uploaded or included. Sends use your existing email recipient and quota; times are approximate.</p><div class="actions"><button type="submit" class="btn primary">Save email preferences</button></div></form><div class="small section">Last agenda: '+e(cloud?.digestStatus?.agenda||"Not sent")+' · Last summary: '+e(cloud?.digestStatus?.summary||"Not sent")+'</div>')
}
async function saveDigest(v){
 if(!cfg||busy||!advanced){say("Connect and refresh your upgraded reminder service first.");return}
 if((v.agenda==="yes"||v.summary==="yes")&&!confirm("Enable daily emails containing titles and times of items already synchronized with your existing reminder service? No journal entries or local-only tasks will be sent."))return;
 busy=true;
 try{const res=await api("digestSettings",{settings:{agenda:v.agenda==="yes",summary:v.summary==="yes",agendaTime:v.agendaTime,summaryTime:v.summaryTime,zone:String(v.zone||"").trim()}});if(cloud)cloud.digestSettings=res.settings;message="Daily email preferences saved.";say(message)}catch(err){message=err.message;say(message)}finally{busy=false;render()}
}
function setup(){
 const status=verified?"Connected and verified":cfg?"Connection saved — not yet verified":"Not connected";
 return '<div class="section">'+
 panel("Connect your planner",'<div class="row between">'+pill(status,verified?"good":"warn")+(busy?pill("Request in progress"):"")+'</div><form class="section" data-form="gas-connect"><div class="stack"><label class="field"><span>Apps Script web app URL</span><input name="url" type="url" required placeholder="https://script.google.com/macros/s/.../exec"'+attr("value",cfg?.url||"")+'></label><label class="field"><span>Private connection key</span><input name="token" type="password" required autocomplete="off" spellcheck="false" placeholder="64-character key" minlength="64" maxlength="64"></label><label class="row"><input type="checkbox" name="remember" value="yes" '+(cfg?.remember?"checked":"")+'><span>Remember connection (stored unencrypted)</span></label></div><div class="actions"><button class="btn primary" '+(busy?"disabled":"")+'>Verify & connect</button>'+ (cfg?btn("Disconnect","gas-disconnect","","danger"):"")+'</div></form>'+
 (message?'<div class="notice section" role="status">'+e(message)+'</div>':"")+
 '<div class="actions">'+(cfg?btn("Send test email","gas-test","","primary")+btn("Sync existing timed items","gas-sync-all")+btn("Retry pending changes ("+queue().length+")","gas-retry"):"")+'</div><div class="actions"><a class="btn primary" href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">Create Apps Script project</a>'+btn("Copy complete script","gas-copy-code")+'<a class="btn" href="./reminder-service.txt" target="_blank" rel="noopener noreferrer">View script code</a></div>')+'</div>'+
 section(panel("Pending changes",queue().length?'<p>'+queue().length+' operation(s) are waiting for server acknowledgement.</p><div class="stack">'+queue().map(op=>'<div class="row between"><span>'+e(op.kind==="cancel"?"Cancel reminder":op.title||"Schedule reminder")+'</span>'+pill("Pending","warn")+'</div>').join("")+'</div>':empty("No pending synchronization changes.")))+
 section(cfg?cloudPanel():panel("Cloud schedule",empty("Connect the service first.")))+section(digestPanel())
}
async function action(a,b){
 if(!a.startsWith("gas-"))return false;
 if(a==="gas-copy-code"){await copyCode();return true}
 if(busy){say("A reminder request is already running.");return true}
 if(a==="gas-disconnect"){if(window.PlannerCloud?.inFlight){say("A cloud synchronization request is in progress.");return true}
  if(confirm("Disconnect this browser? Existing cloud reminders will continue. Cancel them first if you no longer want emails.")){setCfg(null);message="Disconnected. Previously synchronized cloud reminders remain active.";render()}return true
 }
 if(a==="gas-test"){await testMail();return true}
 if(a==="gas-refresh"){await refreshCloud();return true}
 if(a==="gas-retry"){await flush();return true}
 if(a==="gas-sync-all"){
  if(!cfg){say("Connect the reminder service first.");return true}
  const eligible=S.data.tasks.filter(desired);
  if(!eligible.length){say("No eligible future timed items.");return true}
  if(!confirm("Synchronize "+eligible.length+" future timed item(s) with your private Google service? Only titles, start times, time zones, recurrence rules, reminder preferences and identifiers are shared. Remove any separate Google Calendar reminders if you want to avoid duplicates."))return true;
  eligible.forEach(r=>{enqueue(r,"upsert",cloud?.events?.find(x=>x.id===r.id)?.revision||0);if(r.recurrence){for(const [date,state] of Object.entries(r.occurrenceStates||{})){const t=Date.parse(date+"T"+r.time+":00Z");if(Q.occurs(r.recurrence,r.date,date)&&t>Date.now()-6*86400000&&t<Date.now()+29*86400000&&["done","skip"].includes(state))enqueueOccurrence(r.id,date,state)}}});await flush();return true
 }
 if(a==="gas-sync-one"){let r=local(b.dataset.id);if(r&&desired(r)){let remote=cloud?.events?.find(x=>x.id===r.id);enqueue(r,"upsert",remote?.revision||0);await flush()}return true}
 if(a==="gas-cancel-remote"){
  let r=cloud?.events?.find(x=>x.id===b.dataset.id);if(!r)return true;
  if(!confirm(r.series?"Cancel the entire recurring series and all future emails?":r.seriesId?"Skip this occurrence only?":"Cancel all remaining emails for this cloud appointment?"))return true;
  if(r.seriesId){const master=local(r.seriesId);if(master){master.occurrenceStates=master.occurrenceStates||{};master.occurrenceStates[r.date]="skip"}enqueueOccurrence(r.seriesId,r.date,"skip");await flush();await refreshCloud();return true}
  let own=local(r.id);if(own){own.emailReminders="No";enqueue(own,"cancel",r.revision)}else enqueue({id:r.id,recurrence:r.series?r.recurrence:null},"cancel",r.revision);
  await flush();await refreshCloud();return true
 }
 return true
}
function start(){
 if(cfg&&queue().length)void flush().then(()=>refreshCloud());else if(cfg)void refreshCloud().then(()=>{if(queue().length)void flush()});
 // The shared core's clear button only clears local records. Never silently cancel
 // cloud appointments or imply that a local clear has cancelled scheduled emails.
 document.addEventListener("click",ev=>{let b=ev.target.closest?.('[data-act="clear"]');if(b&&(cfg||S.data.tasks.some(r=>r.reminderRevision)||queue().length)&&!confirm("Clearing local planner data does not cancel emails already scheduled in Google. Pending changes may be lost. Continue with local clearing?")){ev.preventDefault();ev.stopImmediatePropagation()}},true)
}
return {setup,appointment,eventStatus,onSaved,onDelete,onOccurrence,connect,saveDigest,action,start,refreshCloud,planRequest:(action,extra)=>{if(!["plannerRead","plannerWrite","plannerErase"].includes(action))throw Error("Invalid planner request");return api(action,extra)},get connectionId(){return cfg?.url||""},get syncBusy(){return busy},get connected(){return !!cfg},get verified(){return verified},get pending(){return queue().length}};
})();
