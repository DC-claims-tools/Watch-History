
(()=>{
"use strict";
const R=window.PlannerReminders,Q=window.PlannerRepeat;
const S=window.Studio,{$,e,n,fmt,today,day,addDay,attr,btn,pill,metric,panel,empty,grid,section,tabs,field,table,say,save,render}=S;
const defaultZone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||"America/Moncton"}catch(err){return "America/Moncton"}};
const ui={month:today().slice(0,7),selected:today(),editing:"",search:"",filter:"All",draft:null,showOverdue:false,calendarView:"month",journalEdit:"",journalSearch:"",journalDate:"",journalDraft:null};
const F=(k,l,t="text",opts=[],v="",req=false)=>[k,l,t,opts,v,req];
const categories=["Personal","Appointment","Study","Fitness","Career","Errands","Project","Other"];
const statuses=["Planned","In progress","Done"];
const types=["Task","Appointment"];
const zones=()=>[...new Set([defaultZone(),"America/Moncton","America/Toronto","America/Winnipeg","America/Edmonton","America/Vancouver","America/St_Johns","America/Halifax","America/New_York","Europe/London","Asia/Dubai","Asia/Kolkata","UTC"])];
const data=()=>S.data.tasks;
const masterFor=id=>data().find(r=>r.id===id&&r.recurrence);
const lookup=id=>{const r=data().find(x=>x.id===id);if(r)return r;const m=String(id||"").match(/^(.*)_(\d{4})(\d{2})(\d{2})$/);if(!m)return null;const p=masterFor(m[1]),date=m[2]+"-"+m[3]+"-"+m[4];return p&&Q.occurs(p.recurrence,p.date,date)?occurrence(p,date):null};
function occurrence(p,date){
 const id=Q.id(p.id,date),state=p.occurrenceStates?.[date],remote=p.occurrenceRemote?.[date],status=state==="done"?"Done":state==="skip"?"Skipped":"Planned";
 let startAt="";try{startAt=localToUtc(date,p.time,p.zone)}catch(err){}
 return {...p,id,seriesId:p.id,date,startAt,status,recurrence:null,seriesRule:p.recurrence,reminderStatus:remote?.completed?"completed":remote?.skipped?"cancelled":p.reminderStatus,reminderEvent:remote||null,reminderError:p.reminderError,occurrenceStates:undefined,occurrenceRemote:undefined};
}
function forDate(date){return data().flatMap(r=>r.recurrence?(!r.paused&&Q.occurs(r.recurrence,r.date,date)?[occurrence(r,date)]:[]):r.date===date?[r]:[])}
function nextOccurrences(){const out=[];for(let i=0;i<=60;i++){const d=Q.add(today(),i);data().forEach(r=>{if(r.recurrence&&!r.paused&&Q.occurs(r.recurrence,r.date,d))out.push(occurrence(r,d))})}return out}
const reminderMinutes=r=>{try{return Q.minutes(r.reminderMinutes)}catch(err){return Q.DEFAULT.slice()}};
const closed=r=>r.status==="Done"||r.status==="Skipped";
const validDay=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s)))return false;let d=new Date(s+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s};
const parts=(date,zone)=>Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(date).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
function localToUtc(date,time,zone){
 if(!validDay(date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(time)))throw Error("Enter a valid date and start time.");
 const nominal=Date.parse(date+"T"+time+":00Z");
 const offsets=new Set();
 for(let h of [-36,-24,-12,0,12,24,36]){let sample=nominal+h*3600000,p=parts(new Date(sample),zone);let wall=Date.parse(p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute+":"+p.second+"Z");offsets.add(wall-sample)}
 let candidates=[...offsets].map(off=>nominal-off).filter(ms=>{let p=parts(new Date(ms),zone);return p.year+"-"+p.month+"-"+p.day===date&&p.hour+":"+p.minute===time}).sort((a,b)=>a-b);
 if(!candidates.length)throw Error("That local time does not exist because of a daylight-saving change. Choose another time.");
 if(candidates.length>1)throw Error("That local time occurs twice because of a daylight-saving change. Choose an unambiguous time.");
 return new Date(candidates[0]).toISOString()
}
const isTimed=r=>!!r.time&&validDay(r.date)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(r.time));
function epoch(r){if(!isTimed(r))return NaN;try{return Date.parse(localToUtc(r.date,r.time,r.zone||defaultZone()))}catch(err){return NaN}}
const duration=r=>Math.max(5,Math.min(1440,Math.round(n(r.duration)||60)));
const dateLong=s=>validDay(s)?new Date(s+"T12:00:00").toLocaleDateString("en-CA",{weekday:"long",month:"long",day:"numeric",year:"numeric"}):"—";
const formatAt=(ms,zone,withDate=false)=>{try{return new Intl.DateTimeFormat("en-CA",{timeZone:zone,hour:"numeric",minute:"2-digit",hour12:true,...(withDate?{weekday:"short",month:"short",day:"numeric"}:{})}).format(new Date(ms)).replace(/\ba\.m\./gi,"AM").replace(/\bp\.m\./gi,"PM")}catch(err){return "—"}};
function timeText(r){let t=epoch(r);return Number.isFinite(t)?formatAt(t,r.zone||defaultZone()):isTimed(r)?r.time:"All day"}
function rangeText(r){let t=epoch(r);if(!Number.isFinite(t))return timeText(r);let z=r.zone||defaultZone();return formatAt(t,z)+" – "+formatAt(t+duration(r)*60000,z,true)}
function reminderTimes(r){let t=epoch(r);if(!Number.isFinite(t))return [];return reminderMinutes(r).map(minutes=>({minutes,hours:minutes/60,at:t-minutes*60000}))}
function calendarUrl(r){
 let t=epoch(r);if(!Number.isFinite(t))throw Error("Add a valid start time before creating a calendar event.");
 const z=r.zone||defaultZone(),utc=ms=>new Date(ms).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
 const p=new URLSearchParams({action:"TEMPLATE",text:String(r.title||"Appointment"),dates:utc(t)+"/"+utc(t+duration(r)*60000),stz:z,etz:z});
 // Do not transfer private notes. Only the user-chosen title, time and optional location.
 if(r.location&&r.shareLocation==="Yes")p.set("location",String(r.location));
 return "https://calendar.google.com/calendar/r/eventedit?"+p.toString()
}
const slot=r=>String(r.date||"9999-99-99")+"T"+(r.time||"23:59");
const sorted=rs=>[...rs].sort((a,b)=>slot(a).localeCompare(slot(b))||String(a.title).localeCompare(String(b.title)));
const upcoming=()=>sorted(data().filter(r=>!r.recurrence).concat(nextOccurrences()).filter(r=>!closed(r)&&validDay(r.date)&&(isTimed(r)?epoch(r)>=Date.now():r.date>=today())));
function monthShift(month,offset){let d=new Date(month+"-01T12:00:00");d.setMonth(d.getMonth()+offset);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
function overdue(r){return !r.recurrence&&!closed(r)&&validDay(r.date)&&(isTimed(r)?Number.isFinite(epoch(r))&&epoch(r)<Date.now():r.date<today())}
const categoryColors={Personal:"#a9a6ff",Appointment:"#69b9ff",Study:"#c4a4ff",Fitness:"#63d6a6",Career:"#edc477",Errands:"#f1a58f",Project:"#80d7d5",Other:"#aeb9cb"};
const catColor=r=>categoryColors[r.category]||categoryColors.Other;
const eventTime=r=>Number.isFinite(Date.parse(r.startAt))?Date.parse(r.startAt):epoch(r);
function overlaps(r,candidates){
 if(closed(r)||!isTimed(r))return [];
 const a=eventTime(r),end=a+duration(r)*60000;
 if(!Number.isFinite(a))return [];
 return candidates.filter(x=>x.id!==r.id&&!closed(x)&&isTimed(x)).filter(x=>{const t=eventTime(x);return Number.isFinite(t)&&t<end&&t+duration(x)*60000>a})
}
function nearby(date){return Array.from({length:5},(_,i)=>forDate(addDay(date,i-2))).flat()}
function conflictNotice(r){const hits=overlaps(r,nearby(r.date));return hits.length?'<div class="life-conflict">Time overlap: '+hits.map(x=>e(x.title)).join(", ")+'</div>':""}
function info(r){
 const timing=isTimed(r)?'<span class="life-time">'+e(timeText(r))+'</span>':'';
 return '<div class="life-event '+(closed(r)?"done":"")+'" style="--event-color:'+catColor(r)+'"'+(!r.seriesId&&!r.recurrence&&!closed(r)?' draggable="true"'+attr("data-drag-id",r.id)+' title="Drag to another date, or edit to reschedule"':'')+'><button type="button" class="life-event-main" data-act="life-edit"'+attr("data-id",r.id)+'>'+timing+'<span>'+e(r.title)+'</span></button></div>'
}
const dayBtn=(s,label,cls)=>'<button type="button" class="life-date '+cls+'" data-act="life-day"'+attr("data-date",s)+' aria-pressed="'+(s===ui.selected)+'">'+e(label)+'</button>';
function week(){
 return '<div class="life-week">'+Array.from({length:7},(_,i)=>{let s=addDay(today(),i),date=new Date(s+"T12:00:00");return '<div class="life-day '+(s===today()?"today":"")+'"><div class="row between"><span class="small">'+e(date.toLocaleDateString("en-CA",{weekday:"short"}))+'</span>'+dayBtn(s,date.getDate(),"")+'</div>'+sorted(forDate(s)).map(info).join("")+'</div>'}).join("")+'</div>'
}
function monthGrid(){
 const start=ui.month+"-01",offset=new Date(start+"T12:00:00").getDay(),first=addDay(start,-offset),heading=new Date(start+"T12:00:00").toLocaleDateString("en-CA",{month:"long",year:"numeric"});
 return '<div class="row between life-cal-head"><h2>'+e(heading)+'</h2></div><div class="life-month">'+["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(s=>'<div class="life-weekday">'+s+'</div>').join("")+Array.from({length:42},(_,i)=>{let s=addDay(first,i),same=s.slice(0,7)===ui.month,rs=sorted(forDate(s));return '<div class="life-day '+(same?"":"outside ")+(s===today()?"today ":"")+(s===ui.selected?"selected":"")+'"'+attr("data-drop-date",s)+'><div class="row between">'+dayBtn(s,Number(s.slice(-2)),"")+'<button type="button" class="life-plus" title="Add appointment or task" aria-label="Add item on '+e(s)+'" data-act="life-add"'+attr("data-date",s)+'>+</button></div>'+rs.slice(0,3).map(info).join("")+(rs.length>3?'<button type="button" class="life-more" data-act="life-day"'+attr("data-date",s)+'>+'+(rs.length-3)+' more</button>':"")+'</div>'}).join("")+'</div>'
}
function reminderPanel(r){
 const previous=changeNotice(r)?'<div class="notice section">This item may also have a separate Google Calendar copy. Remove or update that copy in Google Calendar manually to avoid duplicate or outdated notifications. <a href="https://calendar.google.com/calendar/u/0/r" target="_blank" rel="noopener noreferrer">Open Google Calendar</a></div>':"";
 if(r.recurrence)return '<div class="life-reminder"><div class="row between"><strong>Recurring reminder schedule</strong>'+R.eventStatus(r)+'</div><p class="small">'+e(r.paused?"Paused":Q.description(r.recurrence))+' · '+e(r.emailReminders==="No"?"Emails disabled":reminderMinutes(r).map(Q.label).join(" · ")||"No reminders selected")+'</p>'+R.appointment(r)+previous+'</div>';
 if(!isTimed(r)||!Number.isFinite(epoch(r)))return previous;
 const now=Date.now(),z=r.zone||defaultZone(),off=r.emailReminders==="No"||closed(r);
 return '<div class="life-reminder"><div class="row between"><strong>Email reminder schedule</strong>'+R.eventStatus(r)+'</div><div class="life-reminder-grid">'+reminderTimes(r).map(x=>'<div><span class="small">'+e(Q.label(x.minutes))+'</span><strong>'+e(formatAt(x.at,z,true))+'</strong><small class="small">'+(off?"Reminders off":x.at<=now?"Scheduled time has passed":"Target email time")+'</small></div>').join("")+'</div><p class="small">These are calculated target times. The Apps Script service checks approximately every five minutes. Its cloud schedule shows confirmed synchronization and send states.</p>'+R.appointment(r)+previous+'</div>'
}
function card(r,detail=false){
 const recurring=!!r.recurrence,instance=!!r.seriesId,closedNow=closed(r),tag=recurring?Q.description(r.recurrence):instance?"Recurring occurrence":r.kind==="Appointment"?"Appointment":"Task";
 const timing=recurring?'Starts '+dateLong(r.date)+' · '+timeText(r)+' · '+Q.description(r.recurrence):dateLong(r.date)+(isTimed(r)?" · "+rangeText(r)+" · "+(r.zone||defaultZone()):" · All day");
 const actions=recurring?btn("Edit series","life-edit",attr("data-id",r.id))+btn(r.paused?"Resume series":"Pause series","life-pause",attr("data-id",r.id))+btn("Delete series","life-delete",attr("data-id",r.id),"danger"):
 instance?btn("Edit series","life-edit",attr("data-id",r.seriesId))+btn(closedNow?"Reopen occurrence":"Complete occurrence","life-toggle",attr("data-id",r.id))+(closedNow?"":btn("Skip occurrence","life-skip",attr("data-id",r.id),"danger")):
 btn("Edit","life-edit",attr("data-id",r.id))+btn(closedNow?"Reopen":"Complete","life-toggle",attr("data-id",r.id))+btn("Delete","life-delete",attr("data-id",r.id),"danger");
 return '<article class="life-record life-scheduled-record'+(closedNow?' is-complete':'')+'" style="--event-color:'+catColor(r)+'"><div class="row between"><div><div class="row"><strong>'+e(r.title)+'</strong>'+pill(tag)+'<span class="life-category-chip"><i></i>'+e(r.category||"Personal")+'</span></div><div class="small">'+e(timing)+'</div></div><div class="row">'+pill(recurring?(r.paused?"Paused":"Active series"):r.status,closedNow?"good":overdue(r)?"warn":"")+pill(r.priority||"Normal")+'</div></div>'+(r.location?'<p class="small section">'+e(r.location)+'</p>':"")+(detail&&!recurring?conflictNotice(r):"")+(r.notes&&detail?'<p class="life-notes">'+e(r.notes)+'</p>':"")+'<div class="actions">'+actions+'</div>'+(detail?reminderPanel(r):isTimed(r)&&!recurring?'<div class="actions">'+btn("Reminders","life-details",attr("data-id",r.id))+'</div>':"")+'</article>'
}
function list(rs,detail=false){return rs.length?'<div class="stack">'+rs.map(r=>card(r,detail)).join("")+'</div>':empty("No scheduled items. Add a task or appointment.")}
function setup(){return R.setup()}
function fresh(date){return {title:"",kind:"Appointment",date:validDay(date)?date:today(),time:"09:00",duration:60,zone:defaultZone(),category:"Personal",priority:"Normal",status:"Planned",location:"",shareLocation:"No",emailReminders:"Yes",reminderMinutes:Q.DEFAULT.slice(),repeatMode:"none",repeatEnd:"never",repeatDays:[],repeatUntil:"",repeatCount:30,customMinutes:"",notes:""}}

const presetMinutes=[2880,1440,720,360,240,120,60,30,15,5,0];
const repeatModes=[["none","Does not repeat"],["daily","Every day"],["weekdays","Monday to Friday"],["weekly","Every week"],["monthly","Every month"],["yearly","Every year"],["custom","Custom weekdays"]];
const repeatEnds=[["never","Never"],["date","On a date"],["count","After a number of occurrences"]];
const weekdays=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
function optionsField(name,label,options,value){return '<label class="field"><span>'+e(label)+'</span><select name="'+name+'">'+options.map(([k,t])=>'<option value="'+e(k)+'"'+(k===value?' selected':'')+'>'+e(t)+'</option>').join("")+'</select></label>'}
function repeatFields(r){
 const mode=r.repeatMode??r.recurrence?.mode??"none",end=r.repeatEnd??r.recurrence?.end??"never",days=r.repeatDays??r.recurrence?.days??[],existing=lookup(ui.editing);
 const choices=existing?repeatModes.filter(([k])=>existing.recurrence?k!=="none":k==="none"):repeatModes;
 return '<section class="life-rule section"><div class="row between"><h3>Repeat schedule</h3>'+pill(mode==="none"?"One-time":"Recurring")+'</div><div class="fields">'+optionsField("repeatMode","Repeat",choices,mode)+(mode!=="none"?optionsField("repeatEnd","Stop repeating",repeatEnds,end):"")+'</div>'+
 (mode==="custom"?'<div class="life-check-grid section">'+weekdays.map((d,i)=>'<label class="life-check"><input type="checkbox" name="day_'+i+'" value="1"'+(days.includes(i)?" checked":"")+'><span>'+d+'</span></label>').join("")+'</div>':"")+
 (mode!=="none"&&end==="date"?'<label class="field section"><span>Last date</span><input type="date" name="repeatUntil" required'+attr("value",r.repeatUntil??r.recurrence?.until??"")+'></label>':"")+
 (mode!=="none"&&end==="count"?'<label class="field section"><span>Number of occurrences</span><input type="number" name="repeatCount" min="1" max="10000" required'+attr("value",r.repeatCount??r.recurrence?.count??30)+'></label>':"")+
 '<p class="small section">'+(existing?"Edit this series to change all future occurrences. ":"")+"Recurring items require a start time. Monthly and yearly rules skip dates that do not exist; weekly rules use the selected first date’s weekday."+'</p></section>'
}
function reminderFields(r){
 const chosen=reminderMinutes(r),custom=r.customMinutes??chosen.filter(m=>!presetMinutes.includes(m)).join(", "),enabled=r.emailReminders!=="No";
 return '<section class="life-rule section"><div class="row between"><h3>Email reminder preferences</h3>'+pill(enabled?chosen.length+" selected":"Emails off")+'</div>'+
 '<p class="small">Select all reminder times you want for this item. A task can have zero to 20 emails per occurrence.</p>'+
 (enabled?'<div class="actions">'+btn("Select all presets","life-remind-all")+btn("Clear all","life-remind-clear")+'</div><div class="life-check-grid section">'+presetMinutes.map(m=>'<label class="life-check"><input type="checkbox" name="reminder_'+m+'" value="1"'+(chosen.includes(m)?" checked":"")+'><span>'+e(Q.label(m))+'</span></label>').join("")+'</div>'+
 '<label class="field section"><span>Additional custom reminders (minutes before, comma-separated)</span><input name="customMinutes" placeholder="e.g. 10, 90, 4320"'+attr("value",custom)+'></label><div class="fields section"><label class="field"><span>Custom amount</span><input name="customAmount" type="number" min="1" placeholder="10"></label>'+optionsField("customUnit","Unit",[["1","Minutes"],["60","Hours"],["1440","Days"]],"1")+'</div><div class="actions">'+btn("Add custom reminder","life-remind-add")+'</div><p class="small">Custom intervals can be up to 7 days before. At-time reminders are checked approximately every five minutes.</p>':'<p class="small">Enable automatic email reminders above to choose times.</p>')+'</section>';
}
function formPrefs(v,prior){
 const mode=v.repeatMode??prior.repeatMode??"none",end=v.repeatEnd??prior.repeatEnd??"never",days=weekdays.map((_,i)=>i).filter(i=>v["day_"+i]==="1");
 const selected=presetMinutes.filter(m=>v["reminder_"+m]==="1"),custom=String(v.customMinutes??"");
 const raw=custom.trim()?custom.split(",").map(x=>x.trim()):[],valid=raw.filter(x=>/^\d+$/.test(x)).map(Number);
 const hidden=v.emailReminders==="No";
 return {repeatMode:mode,repeatEnd:end,repeatDays:mode==="custom"?days:prior.repeatDays||[],repeatUntil:v.repeatUntil??prior.repeatUntil??"",repeatCount:v.repeatCount??prior.repeatCount??30,customMinutes:hidden?prior.customMinutes??"":custom,reminderMinutes:hidden?reminderMinutes(prior):[...new Set([...selected,...valid])],invalidCustom:!hidden&&raw.some(x=>!/^\d+$/.test(x))};
}

function editor(){
 let r=ui.draft||fresh(ui.selected),timed=r.kind==="Appointment";
 const fieldList=[
 F("title","Title","text",[],"",true),
 F("kind","Type","select",types,r.kind),
 F("date","Date","date",[],r.date,true),
 F("time","Start time (optional for tasks)","time",[],r.time||"",timed),
 F("duration","Duration (minutes)","number",[],r.duration||60),
 F("zone","Time zone","select",[...new Set([...zones(),r.zone||defaultZone()])],r.zone||defaultZone()),
 F("category","Category","select",categories,r.category||"Personal"),
 F("priority","Priority","select",["Normal","High","Low"],r.priority||"Normal"),
 F("status","Status","select",statuses,r.status||"Planned"),
 F("location","Location (optional)","text",[],""),
 F("emailReminders","Automatic email reminders (timed items)","select",["Yes","No"],r.emailReminders||"Yes"),
 F("notes","Private notes","textarea",[],"")
 ];
 const values=fieldList.map(f=>field(f,r[f[0]])).join("");
 return panel(ui.editing?"Edit scheduled item":"Add task or appointment",'<form id="life-form" data-form="life-save"><div class="fields">'+values+'</div>'+repeatFields(r)+reminderFields(r)+'<p class="small section">Appointments require a start time. Tasks may be all-day or timed. The end time is calculated from the duration; reminder times use the selected time zone. When connected, future timed items with email reminders enabled are sent to your private reminder service. Location and private notes stay local.</p><div class="actions"><button class="btn primary">'+(ui.editing?"Save changes":"Save item")+'</button>'+btn("Cancel","life-cancel")+'</div></form>')
}
function capture(t){
 const f=$("#life-form");if(!f)return;const v=Object.fromEntries(new FormData(f)),prior=ui.draft||fresh(ui.selected),prefs=formPrefs(v,prior);
 ui.draft={...prior,...v,...prefs};
 if(t&&["kind","repeatMode","repeatEnd","emailReminders"].includes(t.name)){if((v.kind==="Appointment"||prefs.repeatMode!=="none")&&!v.time)ui.draft.time="09:00";render()}
}
function selectDate(s){if(!validDay(s))return;ui.selected=s;ui.month=s.slice(0,7);S.go("calendar")}
function startNew(s){ui.selected=validDay(s)?s:today();ui.month=ui.selected.slice(0,7);ui.editing="";ui.draft=fresh(ui.selected);S.go("planner");window.scrollTo(0,0)}
function edit(id){let r=lookup(id);if(!r)return;if(r.seriesId){r=masterFor(r.seriesId);id=r.id}ui.editing=id;ui.draft={...fresh(r.date),...r,repeatMode:r.recurrence?.mode||"none",repeatEnd:r.recurrence?.end||"never",repeatDays:r.recurrence?.days||[],repeatUntil:r.recurrence?.until||"",repeatCount:r.recurrence?.count||30,customMinutes:reminderMinutes(r).filter(m=>!presetMinutes.includes(m)).join(", "),kind:r.kind==="Appointment"?"Appointment":"Task",time:r.time||"",zone:r.zone||defaultZone(),duration:r.duration||60};S.go("planner");window.scrollTo(0,0)}
function planner(){let rs=sorted(data()).filter(r=>(ui.filter==="All"||r.kind===ui.filter||(ui.filter==="Task"&&r.kind!=="Appointment"))&&(!ui.search.trim()||[r.title,r.category,r.date,r.notes,r.location,r.time].join(" ").toLowerCase().includes(ui.search.trim().toLowerCase())));return '<div class="life-planner">'+editor()+panel("Your schedule",'<div class="fields"><label class="field"><span>Search</span><input id="life-search" type="search"'+attr("value",ui.search)+' placeholder="Search your schedule"></label>'+field(F("filter","Type","select",["All","Appointment","Task"],ui.filter),ui.filter)+'</div><div class="section" id="life-records">'+list(rs,true)+'</div>')+'</div>'}
function calControls(){
 const labels=[["day","Day"],["week","Week"],["month","Month"],["year","Year"]];
 return '<div class="row between life-cal-controls"><div class="row" role="group" aria-label="Calendar view">'+labels.map(([k,l])=>'<button type="button" class="btn '+(ui.calendarView===k?"primary":"")+'" data-act="life-cal-view"'+attr("data-view",k)+' aria-pressed="'+(ui.calendarView===k)+'">'+l+'</button>').join("")+'</div><div class="row">'+btn("Previous","life-cal-step",attr("data-step",-1))+btn("Today","life-today")+btn("Next","life-cal-step",attr("data-step",1))+'</div></div>'
}
function calStep(step){
 let d=ui.selected;
 if(ui.calendarView==="day"||ui.calendarView==="week")d=addDay(d,step*(ui.calendarView==="week"?7:1));
 else{const m=monthShift(ui.month,step*(ui.calendarView==="year"?12:1));d=m+"-"+String(Math.min(+d.slice(-2),new Date(+m.slice(0,4),+m.slice(5),0).getDate())).padStart(2,"0")}
 ui.selected=d;ui.month=d.slice(0,7);render()
}
function categoryLegend(){return '<div class="life-legend">'+Object.entries(categoryColors).map(([k,c])=>'<span><i style="background:'+c+'"></i>'+e(k)+'</span>').join("")+'</div>'}
function calWeek(){
 const start=addDay(ui.selected,-new Date(ui.selected+"T12:00:00").getDay()),last=addDay(start,6);
 return '<h2>'+e(dateLong(start))+' – '+e(dateLong(last))+'</h2><div class="life-week life-advanced-week">'+Array.from({length:7},(_,i)=>{const d=addDay(start,i),rs=sorted(forDate(d));return '<div class="life-day '+(d===today()?"today ":"")+(d===ui.selected?"selected":"")+'"'+attr("data-drop-date",d)+'><div class="row between">'+dayBtn(d,new Date(d+"T12:00:00").toLocaleDateString("en-CA",{weekday:"short",day:"numeric"}),"")+btn("+","life-add",attr("data-date",d),"mini-btn")+'</div>'+rs.map(info).join("")+(rs.length?"":'<p class="small">No items</p>')+'</div>'}).join("")+'</div>'
}
function calYear(){
 const year=ui.month.slice(0,4);
 return '<h2>'+e(year)+'</h2><div class="life-year">'+Array.from({length:12},(_,i)=>{const month=year+"-"+String(i+1).padStart(2,"0"),d=month+"-01",offset=new Date(d+"T12:00:00").getDay(),days=new Date(+year,i+1,0).getDate();return '<section class="life-year-month"><button class="btn life-month-title" data-act="life-year-month"'+attr("data-month",month)+'>'+e(new Date(d+"T12:00:00").toLocaleDateString("en-CA",{month:"long"}))+'</button><div class="life-mini-month">'+["S","M","T","W","T","F","S"].map(x=>'<span class="small">'+x+'</span>').join("")+Array.from({length:offset},()=>'<span></span>').join("")+Array.from({length:days},(_,j)=>{const date=month+"-"+String(j+1).padStart(2,"0"),items=data().filter(r=>r.recurrence?!r.paused&&Q.occurs(r.recurrence,r.date,date):r.date===date);return '<button type="button" class="life-mini-day '+(date===today()?"today ":"")+(date===ui.selected?"selected":"")+'" data-act="life-year-day"'+attr("data-date",date)+attr("aria-label",dateLong(date)+", "+items.length+" scheduled items")+'>'+String(j+1)+(items.length?'<i style="background:'+catColor(items[0])+'"></i>':"")+'</button>'}).join("")+'</div></section>'}).join("")+'</div>'
}
function calDay(rs){
 return '<h2>'+e(dateLong(ui.selected))+'</h2><div class="life-day-agenda"'+attr("data-drop-date",ui.selected)+'>'+ (rs.length?rs.map(r=>'<div class="life-day-entry" style="--event-color:'+catColor(r)+'"><div class="small">'+e(timeText(r))+'</div>'+info(r)+conflictNotice(r)+'</div>').join(""):empty("Nothing scheduled for this day."))+'</div>'
}
function calendar(){let rs=sorted(forDate(ui.selected));const view=ui.calendarView==="day"?calDay(rs):ui.calendarView==="week"?calWeek():ui.calendarView==="year"?calYear():monthGrid();
 return '<section class="panel">'+calControls()+categoryLegend()+'<p class="small">Drag an unfinished one-time item to a different date in week or month view. Its start time stays the same. Edit recurring series or use the editor to change a time. Overlapping timed items are flagged below.</p>'+view+'</section>'+section(panel(dateLong(ui.selected),'<div class="row between"><span class="small">'+rs.length+' scheduled items</span>'+btn("Add appointment / task","life-add",attr("data-date",ui.selected),"primary")+'</div>'+section(list(rs,true))))}
function daily(){
 const rows=sorted(forDate(today())),late=overdueItems(),active=rows.filter(r=>!closed(r)&&!overdue(r)),completed=rows.filter(closed),order=rs=>[...rs].sort((a,b)=>(a.priority==="High"?0:a.priority==="Low"?2:1)-(b.priority==="High"?0:b.priority==="Low"?2:1)||slot(a).localeCompare(slot(b)));
 const morning=active.filter(r=>isTimed(r)&&+r.time.slice(0,2)<12),afternoon=active.filter(r=>isTimed(r)&&+r.time.slice(0,2)>=12&&+r.time.slice(0,2)<18),evening=active.filter(r=>isTimed(r)&&+r.time.slice(0,2)>=18),allDay=active.filter(r=>!isTimed(r));
 const groups=[["Overdue",late],["All-day tasks",allDay],["Morning",morning],["Afternoon",afternoon],["Evening",evening],["Completed / skipped",completed]];
 const focus=order(late).concat(order(active))[0];
 return '<div class="life-hero"><div class="life-hero-copy"><span class="life-date-label">'+lifeIcon("calendar")+e(dateLong(today()))+'</span><h2>Your daily plan</h2><p>Overdue work comes first. High-priority items appear first within each section.</p><div class="actions">'+btn("Add task or appointment","life-add",attr("data-date",today()),"primary")+'</div></div><div class="life-next"><span class="small">NEEDS YOUR ATTENTION</span>'+(focus?'<h3>'+e(focus.title)+'</h3><p>'+e(timeText(focus))+' · '+e(focus.priority||"Normal")+' priority</p>'+btn("View details","life-details",attr("data-id",focus.id)):'<h3>All caught up</h3><p>No unfinished items for today.</p>')+'</div></div>'+'<div class="grid life-metrics life-metrics-three section">'+lifeMetric("Overdue",late.length,"Needs attention","alert","warm")+lifeMetric("Remaining today",active.length,"Still on your schedule","daily","blue")+lifeMetric("Completed today",completed.filter(r=>r.status==="Done").length,"Finished items","check","mint")+'</div>'+'<div class="life-daily-grid section">'+groups.map(([label,items])=>panel(label+' · '+items.length,items.length?order(items).map(r=>'<div class="life-daily-item" style="--event-color:'+catColor(r)+'">'+card(r)+'</div>').join(""):empty("No items"))).join("")+'</div>'
}
function journalRows(){
 const q=ui.journalSearch.trim().toLowerCase();
 const entries=[...(S.data.journal||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date))||Number(b.updated||0)-Number(a.updated||0)).filter(r=>(!ui.journalDate||r.date===ui.journalDate)&&(!q||[r.title,r.body,r.tags,r.date,...(r.links||[]).map(id=>lookup(id)?.title||"")].join(" ").toLowerCase().includes(q)));
 return entries.length?entries.map(r=>'<article class="life-record"><div class="row between"><div><strong>'+e(r.title||"Journal entry")+'</strong><div class="small">'+e(dateLong(r.date))+'</div></div><div class="row">'+btn("Edit","life-journal-edit",attr("data-id",r.id))+btn("Delete","life-journal-delete",attr("data-id",r.id),"danger")+'</div></div><div class="row section">'+String(r.tags||"").split(",").map(t=>t.trim()).filter(Boolean).map(t=>pill(t)).join("")+'</div><p class="life-notes">'+e(r.body)+'</p>'+((r.links||[]).length?'<div class="actions">'+r.links.map(id=>{const x=lookup(id);return x?btn(x.title,"life-details",attr("data-id",id)):'<span class="small">Linked item no longer exists</span>'}).join("")+'</div>':"")+'</article>').join(""):empty("No matching journal entries.")
}
function journal(){
 const r=ui.journalDraft||(S.data.journal||[]).find(x=>x.id===ui.journalEdit)||{date:today(),title:"",body:"",tags:"",links:[]};
 const available=sorted(data().filter(x=>!x.recurrence).concat(data().filter(x=>x.recurrence),forDate(r.date).filter(x=>x.seriesId)));
 const linked=[...new Map(available.map(x=>[x.id,x])).values()];
 return '<div class="life-planner">'+panel(ui.journalEdit?"Edit journal entry":"New journal entry",'<p class="small">Journal entries stay on this device under your existing Data & privacy settings. They are never included in reminder emails.</p><form id="life-journal-form" data-form="life-journal-save"><div class="fields">'+field(F("date","Date","date",[],today(),true),r.date)+field(F("title","Title","text",[],"",true),r.title)+field(F("tags","Tags (comma-separated)"),r.tags)+field(F("body","Journal notes","textarea",[],"",true),r.body)+'</div><label class="field section"><span>Link scheduled activities (optional; Ctrl / Cmd selects multiple)</span><select name="links" multiple size="5">'+linked.map(x=>'<option value="'+e(x.id)+'"'+((r.links||[]).includes(x.id)?" selected":"")+'>'+e(x.title+' · '+x.date+(x.recurrence?' · Series':""))+'</option>').join("")+(r.links||[]).filter(id=>!linked.some(x=>x.id===id)).map(id=>'<option value="'+e(id)+'" selected>'+e(lookup(id)?.title||"Previously linked item")+'</option>').join("")+'</select></label><div class="actions"><button type="submit" class="btn primary">Save entry</button>'+btn("New entry","life-journal-new")+'</div></form>')+panel("Your journal",'<div class="fields"><label class="field"><span>Search notes, titles and tags</span><input id="life-journal-search" type="search"'+attr("value",ui.journalSearch)+' placeholder="Search journal"></label><label class="field"><span>Filter by date</span><input id="life-journal-date" type="date"'+attr("value",ui.journalDate)+'></label></div><div id="life-journal-rows" class="stack section">'+journalRows()+'</div>')+'</div>'
}
function journalSave(v,f){
 const title=String(v.title||"").trim(),body=String(v.body||"").trim(),date=String(v.date||"");
 if(!title||!body||!validDay(date))throw Error("Enter a date, title and journal notes.");
 const old=(S.data.journal||[]).find(x=>x.id===ui.journalEdit),links=[...new Set(Array.from(f?.querySelector?.('[name="links"]')?.selectedOptions||[]).map(x=>x.value))].filter(id=>lookup(id)||(old?.links||[]).includes(id));
 const r={id:old?.id||S.uid(),date,title,body,tags:String(v.tags||"").split(",").map(x=>x.trim()).filter(Boolean).join(", "),links,updated:Date.now()};
 if(old)S.data.journal=S.data.journal.map(x=>x.id===r.id?r:x);else S.data.journal.push(r);
 ui.journalEdit="";ui.journalDraft=null;save();render();say("Journal entry saved locally.")
}
function captureJournal(f){if(!f)return;const v=Object.fromEntries(new FormData(f));ui.journalDraft={...v,links:Array.from(f.querySelector('[name="links"]')?.selectedOptions||[]).map(x=>x.value)}}
function moveItem(id,date){
 const r=lookup(id);if(!r||r.seriesId||r.recurrence||closed(r)||!validDay(date)||r.date===date)return;
 const old={...r},startAt=isTimed(r)?localToUtc(date,r.time,r.zone||defaultZone()):"",next={...r,date,startAt};
 const hits=overlaps(next,nearby(date));
 if(!confirm('Move "'+r.title+'" to '+dateLong(date)+'?'+(hits.length?' This overlaps '+hits.map(x=>x.title).join(", ")+'.':"")+(changeNotice(r)?' Update any separate Google Calendar copy manually.':"")))return;
 if(changeNotice(r))next.calendarStatus="changed";
 S.data.tasks=S.data.tasks.map(x=>x.id===id?next:x);R.onSaved(next,old);ui.selected=date;ui.month=date.slice(0,7);save();render();say("Item rescheduled. Check reminder synchronization.")
}
let dragId="";
document.addEventListener("dragstart",ev=>{const el=ev.target.closest?.("[data-drag-id]");if(!el)return;dragId=el.dataset.dragId;ev.dataTransfer.setData("text/plain",dragId);ev.dataTransfer.effectAllowed="move"});
document.addEventListener("dragover",ev=>{const el=ev.target.closest?.("[data-drop-date]");if(!el||!dragId)return;ev.preventDefault();ev.dataTransfer.dropEffect="move"});
document.addEventListener("drop",ev=>{const el=ev.target.closest?.("[data-drop-date]");if(!el||!dragId)return;ev.preventDefault();const id=dragId;dragId="";try{moveItem(id,el.dataset.dropDate)}catch(err){say(err.message)}});
document.addEventListener("dragend",()=>{dragId=""});

function overviewItems(){return data().filter(r=>!r.recurrence).concat(forDate(today()).filter(r=>r.seriesId))}
function overdueItems(){return sorted(overviewItems().filter(overdue))}
/* Life Dashboard presentation helpers; no data or reminder logic. */
const uiIcons={
 overview:'<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
 daily:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
 planner:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="m8 9 1.4 1.4L12 8m2 1h2m-8 6 1.4 1.4L12 14m2 1h2"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
 journal:'<path d="M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 1 0 0 4h13M8 7h7m-7 4h7m-7 4h4"/>',
 cloud:'<path d="M7 18a5 5 0 0 1-.8-9.9A6.5 6.5 0 0 1 19 10a4 4 0 0 1 0 8h-1"/><path d="m9 16 3-3 3 3m-3-3v8"/>',
 reminders:'<path d="M18 8a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20a2 2 0 0 0 4 0"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 alert:'<path d="M10.3 4.6 3 18a2 2 0 0 0 1.7 3h14.6a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
 arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
 chevron:'<path d="m6 9 6 6 6-6"/>'
};
function lifeIcon(k){return '<svg class="life-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(uiIcons[k]||uiIcons.overview)+'</svg>'}
function lifeNav(){return '<nav class="tabs life-nav" aria-label="Life Dashboard sections">'+[["overview","Overview"],["daily","Today"],["planner","Planner"],["calendar","Calendar"],["journal","Journal"],["cloud","Cloud sync"],["reminders","Email reminders"]].map(([k,label])=>'<button type="button" class="'+(S.tab===k?"active":"")+'" data-act="tab" data-tab="'+k+'" aria-pressed="'+(S.tab===k)+'">'+lifeIcon(k)+'<span>'+label+'</span></button>').join("")+'</nav>'}
function lifeMetric(label,value,subtext,key,tone){
 return '<div class="metric life-stat life-tone-'+tone+'"><div class="life-stat-head"><span>'+e(label)+'</span><i class="life-stat-icon">'+lifeIcon(key)+'</i></div><strong>'+e(value)+'</strong><small class="small">'+e(subtext)+'</small></div>'
}
function overdueMetric(count){return '<button type="button" class="metric life-stat life-overdue-metric '+(count?'has-overdue life-tone-warm':'life-tone-mint')+'" data-act="life-overdue" aria-expanded="'+ui.showOverdue+'" aria-controls="life-overdue-panel"><div class="life-stat-head"><span>Overdue</span><i class="life-stat-icon">'+lifeIcon(count?"alert":"check")+'</i></div><strong>'+count+'</strong><small class="small">'+(ui.showOverdue?'Hide overdue items':'View overdue items')+' <span class="life-overdue-arrow">'+lifeIcon("chevron")+'</span></small></button>'}
function overduePanel(rs){
 if(!ui.showOverdue)return '<div id="life-overdue-panel" hidden></div>';
 return '<div id="life-overdue-panel" class="section"><section class="panel life-overdue-list"><div class="row between"><h2>Overdue tasks and appointments</h2>'+btn("Close list","life-overdue")+'</div><p class="small">'+(rs.length?rs.length+' unfinished '+(rs.length===1?'item is':'items are')+' past the scheduled date or start time.':'You have no overdue items.')+'</p>'+(rs.length?'<div class="stack">'+rs.map(r=>'<article class="life-record"><div class="row between"><div><div class="row"><strong>'+e(r.title)+'</strong>'+pill(r.seriesId?"Recurring occurrence":r.kind==="Appointment"?"Appointment":"Task")+'</div><div class="small">'+e(dateLong(r.date)+(isTimed(r)?" · "+timeText(r)+" · "+(r.zone||defaultZone()):" · All day"))+'</div></div><div class="row">'+pill("Overdue","warn")+pill(r.priority||"Normal")+'</div></div><div class="actions">'+btn("View details","life-details",attr("data-id",r.id))+btn(r.seriesId?"Complete occurrence":"Mark as done","life-toggle",attr("data-id",r.id),"primary")+'</div></article>').join("")+'</div>':empty("All caught up. There are no overdue tasks or appointments."))+'</section></div>'
}
function overview(){let all=overviewItems(),open=all.filter(r=>!closed(r)),late=overdueItems(),next=upcoming(),timed=next.filter(r=>isTimed(r));return '<div class="life-hero life-overview-hero"><div class="life-hero-copy"><span class="life-date-label">'+lifeIcon("calendar")+e(dateLong(today()))+'</span><h2>Plan your day.</h2><p>Keep track of tasks, appointments and important dates.</p><div class="actions">'+btn("Add appointment","life-add",attr("data-date",today()),"primary")+btn("Open calendar","tab",'data-tab="calendar"')+btn("Today’s plan","tab",'data-tab="daily"')+'</div></div><div class="life-next"><span class="small">NEXT TIMED APPOINTMENT / TASK</span>'+(timed[0]?'<h3>'+e(timed[0].title)+'</h3><p>'+lifeIcon("clock")+e(dateLong(timed[0].date))+' · '+e(timeText(timed[0]))+'</p>'+btn("View reminder schedule","life-details",attr("data-id",timed[0].id)):'<h3>Nothing scheduled yet</h3><p>Add your first timed appointment.</p>')+'</div></div>'+'<div class="grid life-metrics section">'+lifeMetric("Open items",open.length,"Unfinished tasks and appointments","planner","violet")+lifeMetric("Due today",open.filter(r=>r.date===today()).length,"Scheduled for today","calendar","blue")+overdueMetric(late.length)+lifeMetric("Upcoming timed items",timed.length,"Future scheduled times","clock","mint")+'</div>'+overduePanel(late)+section(panel("Next seven days",week()))+'<div class="life-overview-upcoming section">'+panel("Upcoming schedule",list(next.slice(0,8)))+'</div>'}
function show(){return '<div class="life-page">'+lifeNav()+(S.tab!=="reminders"?'<div class="row between life-connection-strip"><div class="row">'+pill(R.verified?"Email reminders connected":R.connected?"Reminder connection saved":"Email reminders not connected",R.verified?"good":"warn")+(R.pending?pill(R.pending+" sync pending","warn"):"")+'</div>'+btn("Manage email reminders","tab",'data-tab="reminders"')+'</div>':"")+'<div class="life-content"'+attr("data-view",S.tab)+'>'+({overview,daily,planner,calendar,journal,cloud:()=>window.PlannerCloud.panel(),reminders:()=>setup()+panel("Upcoming timed reminders",list(upcoming().filter(isTimed),true))}[S.tab]||overview)()+'</div></div>'}
function changeNotice(r){return r.calendarStatus==="confirmed"||r.calendarStatus==="opened"||r.calendarStatus==="changed"}
function updateRecord(v){
 let old=lookup(ui.editing),prefs=formPrefs(v,ui.draft||fresh(ui.selected)),kind=types.includes(v.kind)?v.kind:"Task",title=String(v.title||"").trim(),date=String(v.date||""),time=String(v.time||""),zone=String(v.zone||defaultZone()),minutes=Number(v.duration||60);
 if(!title||!validDay(date))throw Error("Enter a title and valid date.");
 if((kind==="Appointment"||prefs.repeatMode!=="none")&&!time)throw Error("A timed or recurring item needs a start time.");
 if(prefs.invalidCustom)throw Error("Enter custom minutes as whole numbers separated by commas.");
 const recurrence=Q.normalize({mode:prefs.repeatMode,days:prefs.repeatDays,end:prefs.repeatEnd,until:prefs.repeatUntil,count:prefs.repeatCount},date),chosen=Q.minutes(prefs.reminderMinutes);
 if(old&&!!old.recurrence!==!!recurrence)throw Error("Create a new item to change between recurring and one-time.");
 if(time&&(!Number.isInteger(minutes)||minutes<5||minutes>1440))throw Error("Duration must be a whole number from 5 to 1440 minutes.");
 let startAt=time?localToUtc(date,time,zone):"";
 const r={...old,id:old?.id||S.uid(),title,kind,date,time,duration:time?minutes:60,zone,startAt,recurrence,reminderMinutes:chosen,paused:old?.paused||false,emailReminders:v.emailReminders==="No"?"No":"Yes",category:categories.includes(v.category)?v.category:"Personal",priority:["Normal","High","Low"].includes(v.priority)?v.priority:"Normal",status:recurrence?"Planned":statuses.includes(v.status)?v.status:"Planned",location:String(v.location||"").trim(),shareLocation:old?.shareLocation||"No",notes:String(v.notes||""),calendarStatus:old?.calendarStatus||"none"};
 if(old&&changeNotice(old)&&["title","date","time","duration","zone","location","shareLocation"].some(k=>String(old[k]??"")!==String(r[k]??"")))r.calendarStatus="changed";
 if(!recurrence&&!closed(r)&&isTimed(r)){const hits=overlaps(r,nearby(r.date));if(hits.length&&!confirm("This time overlaps "+hits.map(x=>x.title).join(", ")+". Save anyway?"))return}
 if(old)S.data.tasks=S.data.tasks.map(x=>x.id===r.id?r:x);else S.data.tasks.push(r);
 R.onSaved(r,old);
 ui.editing="";ui.draft=null;ui.selected=date;ui.month=date.slice(0,7);save();render();say(r.calendarStatus==="changed"?"Saved. If you have a separate Google Calendar event, update or remove it there.":R.connected?"Saved locally. Check the reminder synchronization status.":"Saved locally. Connect the email reminder service to schedule automatic emails.")
}
function details(id){let r=lookup(id);if(!r)return;ui.selected=r.date;ui.month=r.date.slice(0,7);ui.calendarView="day";S.go("calendar")}
S.init({defaults:{tasks:[],reminderQueue:[],journal:[],syncState:{},syncRecovery:[]},defaultTab:"overview",render:show,
 async action(a,b){if(a.startsWith("cloud-")){await window.PlannerCloud.action(a,b);return}if(a.startsWith("gas-")){await R.action(a,b);return}let id=b.dataset.id,r=lookup(id);try{
 if(a==="life-cal-view"&&["day","week","month","year"].includes(b.dataset.view)){ui.calendarView=b.dataset.view;render()}else if(a==="life-cal-step"){calStep(Number(b.dataset.step)===-1?-1:1)}else if(a==="life-year-month"){ui.month=b.dataset.month;ui.selected=ui.month+"-01";ui.calendarView="month";render()}else if(a==="life-year-day"){ui.calendarView="day";selectDate(b.dataset.date)}else if(a==="life-journal-new"){ui.journalEdit="";ui.journalDraft=null;render()}else if(a==="life-journal-edit"){ui.journalEdit=id;ui.journalDraft=null;render()}else if(a==="life-journal-delete"){if(confirm("Delete this journal entry?")){S.data.journal=S.data.journal.filter(x=>x.id!==id);if(ui.journalEdit===id){ui.journalEdit="";ui.journalDraft=null}save();render()}}else if(a==="life-add")startNew(b.dataset.date);else if(a==="life-edit")edit(id);else if(a==="life-details")details(id);else if(a==="life-overdue"){ui.showOverdue=!ui.showOverdue;render();if(ui.showOverdue)$("#life-overdue-panel")?.scrollIntoView?.({block:"nearest",behavior:"auto"});else $('[data-act="life-overdue"]')?.focus?.()}else if(a==="life-cancel"){ui.editing="";ui.draft=null;render()}
 else if(a==="life-remind-all"||a==="life-remind-clear"||a==="life-remind-add"){
  const f=$("#life-form");if(!f)return;const v=Object.fromEntries(new FormData(f));capture();
  if(a==="life-remind-all"){ui.draft.reminderMinutes=[...new Set([...presetMinutes,...ui.draft.reminderMinutes])];Q.minutes(ui.draft.reminderMinutes)}
  else if(a==="life-remind-clear"){ui.draft.reminderMinutes=[];ui.draft.customMinutes=""}
  else{const amount=Number(v.customAmount),m=amount*Number(v.customUnit);if(!Number.isInteger(amount)||amount<1||!Number.isInteger(m)||m>Q.MAX_OFFSET)throw Error("Choose a whole-number interval up to 7 days.");const next=Q.minutes([...new Set([...ui.draft.reminderMinutes,m])]);ui.draft.reminderMinutes=next;ui.draft.customMinutes=next.filter(x=>!presetMinutes.includes(x)).join(", ")}
  render()
 }
 else if(a==="life-day")selectDate(b.dataset.date);
 else if(a==="life-prev"||a==="life-next"){ui.month=monthShift(ui.month,a==="life-prev"?-1:1);ui.selected=ui.month+"-01";render()}
 else if(a==="life-today"){ui.month=today().slice(0,7);ui.selected=today();render()}
 else if(a==="life-pause"&&r?.recurrence){const old={...r};r.paused=!r.paused;R.onSaved(r,old);save();render();say(r.paused?"Series paused. Check synchronization.":"Series resumed. Check synchronization.")}
 else if((a==="life-toggle"||a==="life-skip")&&r?.seriesId){
  const p=masterFor(r.seriesId),state=a==="life-skip"?"skip":closed(r)?"reopen":"done";
  if(!p)return;const start=Date.parse(r.startAt);
  if(R.connected&&p.emailReminders!=="No"&&(!Number.isFinite(start)||start<Date.now()-7*86400000||start>Date.now()+30*86400000))throw Error("Cloud completion and skip actions support occurrences from 7 days ago to 30 days ahead.");
  p.occurrenceStates=p.occurrenceStates||{};if(state==="reopen")delete p.occurrenceStates[r.date];else p.occurrenceStates[r.date]=state;
  R.onOccurrence(p,r,state);save();render();say(state==="done"?"Occurrence completed. Future occurrences are unchanged.":state==="skip"?"Occurrence skipped. Future occurrences are unchanged.":"Occurrence reopened.")
 }
 else if(a==="life-toggle"&&r){const old={...r};r.status=r.status==="Done"?"Planned":"Done";R.onSaved(r,old);save();render();if(changeNotice(r))say("Status updated. Any separate Google Calendar reminders must be managed there.")}
 else if(a==="life-delete"&&r){if(!confirm(r.recurrence?"Delete this entire recurring series and cancel its future reminders?":changeNotice(r)?"Delete this item and request cancellation of its Apps Script reminders? Any separate Google Calendar copy must be removed there.":"Delete this item and request cancellation of any synchronized email reminders?"))return;R.onDelete(r);S.data.tasks=S.data.tasks.filter(x=>x.id!==id);if(ui.editing===id){ui.editing="";ui.draft=null}save();render()}

 }catch(err){say(err.message)}},
 submit(k,v,f){if(k==="life-journal-save"){try{journalSave(v,f)}catch(err){say(err.message)}return}if(k==="gas-digest"){void R.saveDigest(v);return}if(k==="gas-connect"){void R.connect(v);return}if(k==="life-save")try{updateRecord(v)}catch(err){say(err.message)}},
 input(t){if(t.id==="life-journal-search"){ui.journalSearch=t.value;$("#life-journal-rows").innerHTML=journalRows()}else if(t.closest?.("#life-journal-form"))captureJournal(t.closest("#life-journal-form"));else if(t.id==="life-search"){ui.search=t.value;$("#life-records").innerHTML=list(sorted(data()).filter(r=>(ui.filter==="All"||r.kind===ui.filter||(ui.filter==="Task"&&r.kind!=="Appointment"))&&(!ui.search.trim()||[r.title,r.category,r.date,r.notes,r.location,r.time].join(" ").toLowerCase().includes(ui.search.trim().toLowerCase()))),true)}else if(t.closest?.("#life-form")&&!["kind","repeatMode","repeatEnd","emailReminders"].includes(t.name))capture(t)},
 change(t){if(t.id==="life-journal-date"){ui.journalDate=t.value;$("#life-journal-rows").innerHTML=journalRows()}else if(t.closest?.("#life-journal-form"))captureJournal(t.closest("#life-journal-form"));else if(t.name==="filter"){ui.filter=t.value;render()}else if(t.closest?.("#life-form"))capture(t)}
});
R.start();
window.LifePlannerTest={localToUtc,reminderTimes,epoch,monthShift,overlaps,moveItem};
window.PlannerCloud.start();
})();
