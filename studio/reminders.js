
window.PlannerReminders=(()=>{
"use strict";
const Q=window.PlannerRepeat,S=window.Studio,{$,e,attr,btn,pill,panel,empty,section,say,save,render,today}=S;
const KEY="personal-planner-reminder-connection-v1", OFFSETS=[24,12,4,2,1];
let cfg=null,verified=false,busy=false,message="",cloud=null,runId=0;
function endpoint(s){
 let u=new URL(String(s||"").trim());
 if(u.protocol!=="https:"||u.hostname!=="script.google.com"||u.port||u.username||u.password||u.search||u.hash||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname))throw Error("Paste the deployed Apps Script web app URL ending in /exec.");
 return u.href;
}
function key(s){let t=String(s||"").trim();if(!/^[a-fA-F0-9]{64}$/.test(t))throw Error("Paste the 64-character private connection key from your script execution log.");return t}
try{let stored=localStorage.getItem(KEY);if(stored){let v=JSON.parse(stored);cfg={url:endpoint(v.url),token:key(v.token),remember:true}}}catch(err){cfg=null}
function setCfg(c){cfg=c;verified=false;cloud=null;runId++;try{if(c?.remember)localStorage.setItem(KEY,JSON.stringify({url:c.url,token:c.token}));else localStorage.removeItem(KEY)}catch(err){message="Connection is available only in this session; browser storage was unavailable."}}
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
 // Existing unconnected appointments stay private unless explicitly synchronized.
 if(desired(r)){
  if(cfg||known(old)||known(r)){enqueue(r,"upsert",0,old?.status==="Done"&&old?.reminderStatus==="completed");if(cfg)void flush()}
 }else if(known(old)||known(r)){enqueue(r,"cancel");if(cfg)void flush()}
}
function onDelete(r){if(known(r)){enqueue(r,"cancel");if(cfg)void flush()}}
function enqueueOccurrence(seriesId,date,state){
 const id=Q.id(seriesId,date),old=queue().find(x=>x.id===id),rev=Math.max(Date.now(),Number(old?.revision||0)+1);
 S.data.reminderQueue=queue().filter(x=>x.id!==id);
 S.data.reminderQueue.push({id,seriesId,date,opId:S.uid(),revision:rev,kind:"occurrence",occurrenceState:state});save()
}
function onOccurrence(master,r,state){
 if(master.emailReminders==="No"||(!cfg&&!known(master)))return;
 if(!known(master)&&cfg)enqueue(master,"upsert");
 enqueueOccurrence(master.id,r.date,state);if(cfg)void flush()
}
function applyOccurrenceRemote(remote){
 const master=local(remote?.seriesId);if(!master?.recurrence||!Q.validDate(remote.date))return;
 master.occurrenceStates=master.occurrenceStates||{};master.occurrenceRemote=master.occurrenceRemote||{};
 if(remote.completed)master.occurrenceStates[remote.date]="done";else if(remote.skipped)master.occurrenceStates[remote.date]="skip";else delete master.occurrenceStates[remote.date];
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
async function ping(){const payload=await api("ping");verifyVersion(payload);verified=true;return payload}
function applyRemote(r,event,state,revision){if(!r)return;r.reminderStatus=state;r.reminderRevision=event?.revision??revision;r.reminderEvent=event||null;delete r.reminderError;if(event?.series)r.paused=!!event.paused;if(state==="completed"){r.status="Done";}}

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
 if(busy)return;let url,token;
 try{url=endpoint(v.url);token=key(v.token)}catch(err){display(err.message);return}
 if(!confirm("Connect this planner to your personal Apps Script deployment? Timed appointments saved after connecting will send only the title, start time, time zone, recurrence rule, reminder preferences and event identifier to your private reminder service. No notes or location are sent."))return;
 busy=true;let temp={url,token,remember:v.remember==="yes"};
 try{
  const p=await api("ping",{},temp);
  verifyVersion(p);
  setCfg(temp);verified=true;message="Connection verified. Save a timed appointment to schedule reminders, or synchronize existing items below.";
 }catch(err){message=err.message}
 finally{busy=false;render();say(message)}
 if(verified&&queue().length)await flush()
}
async function refreshCloud(){
 if(!cfg||busy)return;
 busy=true;try{if(!verified)await ping();const p=await api("list");if(!Array.isArray(p.events))throw Error("Invalid cloud schedule response.");cloud=p;for(const remote of p.events){if(remote.seriesId){if(!queue().some(op=>op.id===remote.id||op.id===remote.seriesId))applyOccurrenceRemote(remote);continue}const r=local(remote.id);if(r&&!queue().some(op=>op.id===r.id)&&Date.parse(r.startAt)===Date.parse(remote.startAt)&&Number(r.reminderRevision||0)<=remote.revision){applyRemote(r,remote,remote.completed?"completed":"scheduled",remote.revision)}}save();message="Cloud schedule retrieved."}catch(err){message=err.message;verified=false}
 finally{busy=false;render();say(message)}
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
 if(!cloud)return panel("Cloud reminder schedule",'<p class="muted">Check the actual server-side appointments and email states, including items deleted from the local planner. Google checks every five minutes.</p>'+btn("Refresh cloud schedule","gas-refresh","","primary"));
 const events=cloud.events;
 return panel("Cloud reminder schedule",'<div class="row between"><div><span class="small">Last scheduler check: '+e(cloud.lastRun?new Date(cloud.lastRun).toLocaleString():"Not recorded yet")+'</span><p class="small">Remaining planner email budget (estimate): '+e(cloud.quota)+'</p></div>'+btn("Refresh","gas-refresh")+'</div>'+
 (events.length?'<div class="stack">'+events.map(r=>'<div class="life-record"><div class="row between"><div><strong>'+e(r.title)+'</strong><div class="small">'+e(r.series?(Q.description(r.recurrence)+(r.paused?" · Paused":" · Active")+" · "+r.time):r.startAt)+" · "+e(r.zone)+'</div></div>'+(r.completed?pill("Completed — emails stopped","good"):r.skipped?pill("Skipped — emails stopped","good"):btn(r.series?"Cancel entire series":r.seriesId?"Skip occurrence":"Cancel cloud reminders","gas-cancel-remote",attr("data-id",r.id),"danger"))+'</div><div class="life-server-states">'+(Array.isArray(r.reminders)?r.reminders.map(x=>'<div><span class="small">'+e(reminderLabel(x))+'</span> <strong>'+e(stateLabel(x.state))+'</strong></div>').join(""):"")+'</div></div>').join("")+'</div>':empty("No appointments are currently stored in this reminder service.")))
}
function setup(){
 const status=verified?"Connected and verified":cfg?"Connection saved — not yet verified":"Not connected";
 return '<div class="notice"><strong>Automatic email reminders with Google Apps Script</strong><p class="section">Choose individual reminder times for every timed task or appointment, including recurring items. The default is 24, 12, 4, 2 and 1 hour before. Each email includes a private completion link that stops the remaining emails for only that occurrence. Google checks approximately every five minutes, including when your browser is closed. Times already passed when saved are skipped.</p></div>'+
 '<div class="life-planner">'+panel("1. Install the private Google service",'<p>Use your personal Google account, not a work-managed account. <strong>Already connected?</strong> Add Gmail API under Services (+) in Apps Script. Copy the complete updated script, replace Code.gs, save, run authorizeGmailReminderService once and authorize access (one test email), then use Deploy → Manage deployments → Edit → New version → Deploy. Do not rerun installation. Your existing key and stored recipient remain unchanged.</p><p>New users: follow these steps once.</p><ol class="life-setup-steps"><li>Open a new Apps Script project. Add Gmail API under Services (+). Replace everything in Code.gs with the supplied script.</li><li>Save. Select <strong>installReminderService</strong> in the function menu, click Run, then authorize email sending and the scheduled trigger.</li><li>Open the execution log. Copy the private connection key. Keep it private. Running installation again rotates the key.</li><li>Click Deploy → New deployment → Web app. Set Execute as <strong>Me</strong> and Who has access to <strong>Anyone</strong> (anonymous requests; the script rejects requests without your key).</li><li>Deploy, copy the Web app URL ending in /exec, and enter it in the connection form.</li></ol><div class="actions"><a class="btn primary" href="https://script.google.com/home/projects/create" target="_blank" rel="noopener noreferrer">Create Apps Script project</a>'+btn("Copy complete script","gas-copy-code")+'<a class="btn" href="./reminder-service.txt" target="_blank" rel="noopener noreferrer">View script code</a></div><p class="small section">The public script contains no credentials. The actual deployed service runs in your Google account and only sends to the recipient configured privately in its script properties. Keep your key and deployment URL private.</p>')+
 panel("2. Connect your planner",'<div class="row between">'+pill(status,verified?"good":"warn")+(busy?pill("Request in progress"):"")+'</div><form class="section" data-form="gas-connect"><div class="stack"><label class="field"><span>Apps Script web app URL</span><input name="url" type="url" required placeholder="https://script.google.com/macros/s/.../exec"'+attr("value",cfg?.url||"")+'></label><label class="field"><span>Private connection key</span><input name="token" type="password" required autocomplete="off" spellcheck="false" placeholder="64-character key" minlength="64" maxlength="64"></label><label class="row"><input type="checkbox" name="remember" value="yes" '+(cfg?.remember?"checked":"")+'><span>Remember connection on this trusted personal browser</span></label></div><div class="actions"><button class="btn primary" '+(busy?"disabled":"")+'>Verify & connect</button>'+ (cfg?btn("Disconnect","gas-disconnect","","danger"):"")+'</div></form><p class="small section">The key is not saved in your planner JSON backup or GitHub. If you enable remembering, it is stored in browser localStorage, not encrypted. Scripts on this website origin and software with access to the browser may access it. Do not connect on a shared or managed device.</p>'+
 (message?'<div class="notice section" role="status">'+e(message)+'</div>':"")+
 '<div class="actions">'+(cfg?btn("Send test email","gas-test","","primary")+btn("Sync existing timed items","gas-sync-all")+btn("Retry pending changes ("+queue().length+")","gas-retry"):"")+'</div><p class="small section">Existing appointments are not uploaded until you choose Sync existing timed items. Enable Data & privacy → Remember my data on this device if you want pending changes and planner entries to survive refresh.</p>')+'</div>'+
 section(panel("Pending changes",queue().length?'<p>'+queue().length+' operation(s) are waiting for server acknowledgement.</p><div class="stack">'+queue().map(op=>'<div class="row between"><span>'+e(op.kind==="cancel"?"Cancel reminder":op.title||"Schedule reminder")+'</span>'+pill("Pending","warn")+'</div>').join("")+'</div>':empty("No pending synchronization changes.")))+
 section(cfg?cloudPanel():panel("Cloud schedule",empty("Connect the service first.")))+
 section(panel("Important behavior",'<p>Edits, completed items and deletes are synchronized when connected; if a request fails, retry pending changes before leaving the page. An acknowledged cloud schedule continues even when this browser is closed or disconnected. Clearing local data does not cancel cloud reminders. Cancel them in the cloud schedule first.</p><p>Click Refresh cloud schedule after completing an appointment from an email to update its local planner status. Reopening a completed item in the planner can schedule its remaining future reminders again. Google email quotas and execution delays apply. A sent state means the Google send call succeeded, not guaranteed inbox delivery. If several windows were missed during an outage, only the latest due reminder is attempted before the appointment. A rare failure after sending but before saving its state can cause a duplicate. Do not also schedule Google Calendar reminders unless you intentionally want both.</p>'))
}
async function action(a,b){
 if(!a.startsWith("gas-"))return false;
 if(a==="gas-copy-code"){await copyCode();return true}
 if(busy){say("A reminder request is already running.");return true}
 if(a==="gas-disconnect"){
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
return {setup,appointment,eventStatus,onSaved,onDelete,onOccurrence,connect,action,start,get connected(){return !!cfg},get verified(){return verified},get pending(){return queue().length}};
})();
