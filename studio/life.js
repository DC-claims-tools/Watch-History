
(()=>{
"use strict";
const S=window.Studio,{apps,base,$,e,n,fmt,today,day,addDay,attr,btn,pill,metric,panel,empty,grid,section,tabs,field,table,say,save,render}=S;
const defaultZone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||"America/Moncton"}catch(err){return "America/Moncton"}};
const ui={month:today().slice(0,7),selected:today(),editing:"",search:"",filter:"All",draft:null};
const F=(k,l,t="text",opts=[],v="",req=false)=>[k,l,t,opts,v,req];
const categories=["Personal","Appointment","Study","Fitness","Career","Errands","Project","Other"];
const statuses=["Planned","In progress","Done"];
const types=["Task","Appointment"];
const zones=()=>[...new Set([defaultZone(),"America/Moncton","America/Toronto","America/Winnipeg","America/Edmonton","America/Vancouver","America/St_Johns","America/Halifax","America/New_York","Europe/London","Asia/Dubai","Asia/Kolkata","UTC"])];
const data=()=>S.data.tasks;
const lookup=id=>data().find(r=>r.id===id);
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
function reminderTimes(r){let t=epoch(r);if(!Number.isFinite(t))return [];return [8,4,1].map(hours=>({hours,at:t-hours*3600000}))}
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
const upcoming=()=>sorted(data().filter(r=>r.status!=="Done"&&validDay(r.date)&&(isTimed(r)?epoch(r)>=Date.now():r.date>=today())));
function monthShift(month,offset){let d=new Date(month+"-01T12:00:00");d.setMonth(d.getMonth()+offset);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
function overdue(r){return r.status!=="Done"&&validDay(r.date)&&(isTimed(r)?Number.isFinite(epoch(r))&&epoch(r)<Date.now():r.date<today())}
function info(r){
 const timing=isTimed(r)?'<span class="life-time">'+e(timeText(r))+'</span>':'';
 return '<div class="life-event '+(r.status==="Done"?"done":"")+'"><button type="button" class="life-event-main" data-act="life-edit"'+attr("data-id",r.id)+'>'+timing+'<span>'+e(r.title)+'</span></button></div>'
}
const dayBtn=(s,label,cls)=>'<button type="button" class="life-date '+cls+'" data-act="life-day"'+attr("data-date",s)+' aria-pressed="'+(s===ui.selected)+'">'+e(label)+'</button>';
function week(){
 return '<div class="life-week">'+Array.from({length:7},(_,i)=>{let s=addDay(today(),i),date=new Date(s+"T12:00:00");return '<div class="life-day '+(s===today()?"today":"")+'"><div class="row between"><span class="small">'+e(date.toLocaleDateString("en-CA",{weekday:"short"}))+'</span>'+dayBtn(s,date.getDate(),"")+'</div>'+sorted(data().filter(r=>r.date===s)).map(info).join("")+'</div>'}).join("")+'</div>'
}
function monthGrid(){
 const start=ui.month+"-01",offset=new Date(start+"T12:00:00").getDay(),first=addDay(start,-offset),heading=new Date(start+"T12:00:00").toLocaleDateString("en-CA",{month:"long",year:"numeric"});
 return '<div class="row between life-cal-head"><h2>'+e(heading)+'</h2><div class="row">'+btn("Previous","life-prev")+btn("Today","life-today")+btn("Next","life-next")+'</div></div><div class="life-month">'+["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(s=>'<div class="life-weekday">'+s+'</div>').join("")+Array.from({length:42},(_,i)=>{let s=addDay(first,i),same=s.slice(0,7)===ui.month,rs=sorted(data().filter(r=>r.date===s));return '<div class="life-day '+(same?"":"outside ")+(s===today()?"today ":"")+(s===ui.selected?"selected":"")+'"><div class="row between">'+dayBtn(s,Number(s.slice(-2)),"")+'<button type="button" class="life-plus" title="Add appointment or task" aria-label="Add item on '+e(s)+'" data-act="life-add"'+attr("data-date",s)+'>+</button></div>'+rs.slice(0,3).map(info).join("")+(rs.length>3?'<button type="button" class="life-more" data-act="life-day"'+attr("data-date",s)+'>+'+(rs.length-3)+' more</button>':"")+'</div>'}).join("")+'</div>'
}
function reminderPanel(r){
 if(!isTimed(r)||!Number.isFinite(epoch(r)))return changeNotice(r)?'<div class="notice section">This item previously had a Google Calendar copy. Update or remove its event in Google Calendar manually. <a href="https://calendar.google.com/calendar/u/0/r" target="_blank" rel="noopener noreferrer">Open Calendar</a></div>':"";
 const now=Date.now(),z=r.zone||defaultZone();
 return '<div class="life-reminder"><div class="row between"><strong>Email reminder schedule</strong>'+pill(r.calendarStatus==="confirmed"?"Saved in Google Calendar (self-confirmed)":r.calendarStatus==="changed"?"Calendar update needed":"Calendar setup required",r.calendarStatus==="confirmed"?"good":"warn")+'</div><div class="life-reminder-grid">'+reminderTimes(r).map(x=>'<div><span class="small">'+x.hours+' hours before</span><strong>'+e(formatAt(x.at,z,true))+'</strong><small class="small">'+(x.at<=now?"Time already passed":"Planned email time")+'</small></div>').join("")+'</div><p class="small">Google Calendar must have email notifications set to 8, 4 and 1 hours, and the event must be saved there. These are calculated times, not email delivery confirmations.</p><div class="actions">'+btn(changeNotice(r)?"Open Google Calendar":"Add to Google Calendar","life-google",attr("data-id",r.id),"primary")+btn(r.calendarStatus==="confirmed"?"Mark as not saved":"I saved the event","life-confirm-calendar",attr("data-id",r.id))+(r.calendarStatus==="opened"?btn("Retry new event","life-calendar-retry",attr("data-id",r.id)):"")+'<a class="btn" href="https://calendar.google.com/calendar/u/0/r/settings" target="_blank" rel="noopener noreferrer">Calendar settings</a></div></div>'
}
function card(r,detail=false){
 return '<article class="life-record"><div class="row between"><div><div class="row"><strong>'+e(r.title)+'</strong>'+pill(r.kind==="Appointment"?"Appointment":"Task")+'</div><div class="small">'+e(dateLong(r.date))+(isTimed(r)?" · "+e(rangeText(r))+" · "+e(r.zone||defaultZone()):" · All day")+'</div></div><div class="row">'+pill(r.status,r.status==="Done"?"good":overdue(r)?"warn":"")+pill(r.priority||"Normal")+'</div></div>'+(r.location?'<p class="small section">'+e(r.location)+'</p>':"")+(r.notes&&detail?'<p class="life-notes">'+e(r.notes)+'</p>':"")+'<div class="actions">'+btn("Edit","life-edit",attr("data-id",r.id))+btn(r.status==="Done"?"Reopen":"Complete","life-toggle",attr("data-id",r.id))+btn("Delete","life-delete",attr("data-id",r.id),"danger")+'</div>'+(detail?reminderPanel(r):isTimed(r)?'<div class="actions">'+btn("Reminders","life-details",attr("data-id",r.id))+'</div>':"")+'</article>'
}
function list(rs,detail=false){return rs.length?'<div class="stack">'+rs.map(r=>card(r,detail)).join("")+'</div>':empty("No scheduled items. Add a task or appointment.")}
function setup(){return '<div class="notice life-help"><strong>Enable 3 email reminders with Google Calendar</strong><p>Set up one personal calendar with three default <b>Email</b> notifications: 8 hours, 4 hours and 1 hour before each timed event. Then use <b>Add to Google Calendar</b> on your appointment, select that calendar, verify the notifications and save. Emails are sent by Google, not this website.</p><details><summary>One-time setup instructions</summary><ol><li>Open Google Calendar on your personal account. Create a separate calendar named Personal Planner if you want these reminders only for appointments from this dashboard.</li><li>Open Settings, select that calendar under Settings for my calendars, then find Event notifications.</li><li>Add three notifications, each set to Email: 8 hours, 4 hours and 1 hour. Remove unwanted default alerts if desired.</li><li>For a timed appointment, click Add to Google Calendar. Choose the configured calendar, check the three notifications and click Save.</li><li>Return here and choose I saved the event. Changes or deletions here do not automatically update Google Calendar; edit or remove the corresponding Google event manually.</li></ol><p>Use a personal account. The appointment title, timing, time zone, and optionally its location are shared only when you open the calendar handoff. Private notes are not included. No email address or credentials are stored in the public repository.</p><div class="actions"><a class="btn" href="https://calendar.google.com/calendar/u/0/r/settings" target="_blank" rel="noopener noreferrer">Open calendar settings</a><a class="btn" href="https://support.google.com/calendar/answer/37242" target="_blank" rel="noopener noreferrer">Google reminder instructions</a></div></details></div>'}
function fresh(date){return {title:"",kind:"Appointment",date:validDay(date)?date:today(),time:"09:00",duration:60,zone:defaultZone(),category:"Personal",priority:"Normal",status:"Planned",location:"",shareLocation:"No",notes:""}}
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
 F("shareLocation","Include location in Google Calendar?","select",["No","Yes"],r.shareLocation||"No"),
 F("notes","Private notes","textarea",[],"")
 ];
 const values=fieldList.map(f=>field(f,r[f[0]])).join("");
 return panel(ui.editing?"Edit scheduled item":"Add task or appointment",'<form id="life-form" data-form="life-save"><div class="fields">'+values+'</div><p class="small section">Appointments require a start time. Tasks may be all-day or timed. The end time is calculated from the duration; dates and reminder times use the selected time zone.</p><div class="actions"><button class="btn primary">'+(ui.editing?"Save changes":"Save item")+'</button>'+btn("Cancel","life-cancel")+'</div></form>')
}
function capture(t){let f=$("#life-form");if(!f)return;let v=Object.fromEntries(new FormData(f));ui.draft={...ui.draft,...v};if(t?.name==="kind"){if(v.kind==="Appointment"&&!v.time)ui.draft.time="09:00";render()}}
function selectDate(s){if(!validDay(s))return;ui.selected=s;ui.month=s.slice(0,7);S.go("calendar")}
function startNew(s){ui.selected=validDay(s)?s:today();ui.month=ui.selected.slice(0,7);ui.editing="";ui.draft=fresh(ui.selected);S.go("planner");window.scrollTo(0,0)}
function edit(id){let r=lookup(id);if(!r)return;ui.editing=id;ui.draft={...fresh(r.date),...r,kind:r.kind==="Appointment"?"Appointment":"Task",time:r.time||"",zone:r.zone||defaultZone(),duration:r.duration||60};S.go("planner");window.scrollTo(0,0)}
function planner(){let rs=sorted(data()).filter(r=>(ui.filter==="All"||r.kind===ui.filter||(ui.filter==="Task"&&r.kind!=="Appointment"))&&(!ui.search.trim()||[r.title,r.category,r.date,r.notes,r.location,r.time].join(" ").toLowerCase().includes(ui.search.trim().toLowerCase())));return '<div class="life-planner">'+editor()+panel("Your schedule",'<div class="fields"><label class="field"><span>Search</span><input id="life-search" type="search"'+attr("value",ui.search)+' placeholder="Search your schedule"></label>'+field(F("filter","Type","select",["All","Appointment","Task"],ui.filter),ui.filter)+'</div><div class="section" id="life-records">'+list(rs,true)+'</div>')+'</div>'}
function calendar(){let rs=sorted(data().filter(r=>r.date===ui.selected));return '<section class="panel">'+monthGrid()+'</section>'+section(panel(dateLong(ui.selected),'<div class="row between"><span class="small">'+rs.length+' scheduled items</span>'+btn("Add appointment / task","life-add",attr("data-date",ui.selected),"primary")+'</div>'+section(list(rs,true))))}
function overview(){let all=data(),open=all.filter(r=>r.status!=="Done"),next=upcoming(),timed=next.filter(r=>isTimed(r));return '<div class="life-hero"><div><span class="small">YOUR PERSONAL WORKSPACE</span><h2>Plan your day.</h2><p>Keep track of tasks, appointments and important dates.</p><div class="actions">'+btn("Add appointment","life-add",attr("data-date",today()),"primary")+btn("Open calendar","tab",'data-tab="calendar"')+'</div></div><div class="life-next"><span class="small">NEXT TIMED APPOINTMENT / TASK</span>'+(timed[0]?'<h3>'+e(timed[0].title)+'</h3><p>'+e(dateLong(timed[0].date))+' · '+e(timeText(timed[0]))+'</p>'+btn("View reminder schedule","life-details",attr("data-id",timed[0].id)):'<h3>Nothing scheduled yet</h3><p>Add your first timed appointment.</p>')+'</div></div>'+section(grid(metric("Open items",open.length),metric("Due today",open.filter(r=>r.date===today()).length),metric("Overdue",open.filter(overdue).length),metric("Upcoming timed items",timed.length)))+section(panel("Next seven days",week()))+section(panel("Upcoming schedule",list(next.slice(0,8))))+section('<h2>Your studios</h2><div class="links">'+apps.filter(a=>a[0]!=="life").map(a=>'<a class="appcard" href="'+base+a[5]+'"><span class="mark" style="background:'+a[3]+'">'+a[4]+'</span><strong>'+e(a[1])+'</strong><small>'+e(a[2])+'</small></a>').join("")+'</div>')+section('<h2>Existing websites</h2><div class="links">'+[["Watch History","Your movies and shows","../"],["CIP C13","Study and practice tests","../c13/"],["Citizenship","Study guide and mock exams","../citizenship/"]].map(([title,desc,path])=>'<a class="appcard" href="'+base+path+'"><strong>'+title+'</strong><small>'+desc+'</small></a>').join("")+'</div>')}
function show(){return '<div class="life-page">'+tabs([["overview","Overview"],["planner","Planner"],["calendar","Calendar"],["reminders","Email reminders"]])+({overview,planner,calendar,reminders:()=>setup()+panel("Upcoming timed reminders",list(upcoming().filter(isTimed),true))}[S.tab]||overview)()+'</div>'}
function changeNotice(r){return r.calendarStatus==="confirmed"||r.calendarStatus==="opened"||r.calendarStatus==="changed"}
function updateRecord(v){
 let old=lookup(ui.editing),kind=types.includes(v.kind)?v.kind:"Task",title=String(v.title||"").trim(),date=String(v.date||""),time=String(v.time||""),zone=String(v.zone||defaultZone()),minutes=Number(v.duration||60);
 if(!title||!validDay(date))throw Error("Enter a title and valid date.");
 if(kind==="Appointment"&&!time)throw Error("An appointment needs a start time.");
 if(time&&(!Number.isInteger(minutes)||minutes<5||minutes>1440))throw Error("Duration must be a whole number from 5 to 1440 minutes.");
 let startAt=time?localToUtc(date,time,zone):"";
 const r={id:old?.id||S.uid(),title,kind,date,time,duration:time?minutes:60,zone,startAt,category:categories.includes(v.category)?v.category:"Personal",priority:["Normal","High","Low"].includes(v.priority)?v.priority:"Normal",status:statuses.includes(v.status)?v.status:"Planned",location:String(v.location||"").trim(),shareLocation:v.shareLocation==="Yes"?"Yes":"No",notes:String(v.notes||""),calendarStatus:old?.calendarStatus||"none"};
 if(old&&changeNotice(old)&&["title","date","time","duration","zone","location","shareLocation"].some(k=>String(old[k]??"")!==String(r[k]??"")))r.calendarStatus="changed";
 if(old)S.data.tasks=S.data.tasks.map(x=>x.id===r.id?r:x);else S.data.tasks.push(r);
 ui.editing="";ui.draft=null;ui.selected=date;ui.month=date.slice(0,7);save();render();say(r.calendarStatus==="changed"?"Saved. Update the corresponding Google Calendar event to avoid outdated reminders.":"Saved. Timed reminders can be set through Google Calendar.")
}
function details(id){let r=lookup(id);if(!r)return;ui.selected=r.date;ui.month=r.date.slice(0,7);S.go("calendar")}
function google(r){
 if(r.calendarStatus==="confirmed"||r.calendarStatus==="changed"||r.calendarStatus==="opened"){
  if(!confirm("A Google Calendar copy may already exist. Open your calendar to find, edit or delete that event rather than creating a duplicate?"))return;
  window.open("https://calendar.google.com/calendar/u/0/r","_blank","noopener,noreferrer");return
 }
 if(!confirm("Open Google Calendar with this event title, date, time and time zone"+(r.shareLocation==="Yes"&&r.location?", and location":"")+". Private notes are not included. You will need to save the event in Google Calendar."))return;
 const url=calendarUrl(r);window.open(url,"_blank","noopener,noreferrer");r.calendarStatus="opened";save();render();say("Calendar handoff opened. Save the event there and verify its three email notifications.")
}
S.init({defaults:{tasks:[]},defaultTab:"overview",render:show,
 action(a,b){let id=b.dataset.id,r=lookup(id);try{
 if(a==="life-add")startNew(b.dataset.date);else if(a==="life-edit")edit(id);else if(a==="life-details")details(id);else if(a==="life-cancel"){ui.editing="";ui.draft=null;render()}
 else if(a==="life-day")selectDate(b.dataset.date);
 else if(a==="life-prev"||a==="life-next"){ui.month=monthShift(ui.month,a==="life-prev"?-1:1);ui.selected=ui.month+"-01";render()}
 else if(a==="life-today"){ui.month=today().slice(0,7);ui.selected=today();render()}
 else if(a==="life-toggle"&&r){r.status=r.status==="Done"?"Planned":"Done";save();render();if(changeNotice(r))say("Status updated locally. Google Calendar reminders remain until you update the Google event.")}
 else if(a==="life-delete"&&r){if(!confirm(changeNotice(r)?"Delete this item locally? Its Google Calendar copy and reminders must be removed separately.":"Delete this scheduled item?"))return;S.data.tasks=S.data.tasks.filter(x=>x.id!==id);if(ui.editing===id){ui.editing="";ui.draft=null}save();render()}
 else if(a==="life-google"&&r)google(r);
 else if(a==="life-calendar-retry"&&r){if(!confirm("Only retry if no event was saved in Google Calendar. Creating another copy could produce duplicate reminders. Continue?"))return;r.calendarStatus="none";save();google(r);}
 else if(a==="life-confirm-calendar"&&r){if(r.calendarStatus==="confirmed"){r.calendarStatus="opened"}else{if(!confirm("Confirm that you saved or updated the event in your personal Google Calendar and verified its 8-hour, 4-hour and 1-hour email notifications."))return;r.calendarStatus="confirmed"}save();render()}
 }catch(err){say(err.message)}},
 submit(k,v){if(k==="life-save")try{updateRecord(v)}catch(err){say(err.message)}},
 input(t){if(t.id==="life-search"){ui.search=t.value;$("#life-records").innerHTML=list(sorted(data()).filter(r=>(ui.filter==="All"||r.kind===ui.filter||(ui.filter==="Task"&&r.kind!=="Appointment"))&&(!ui.search.trim()||[r.title,r.category,r.date,r.notes,r.location,r.time].join(" ").toLowerCase().includes(ui.search.trim().toLowerCase()))),true)}else if(t.closest?.("#life-form"))capture(t)},
 change(t){if(t.name==="filter"){ui.filter=t.value;render()}else if(t.closest?.("#life-form"))capture(t)}
});
window.LifePlannerTest={localToUtc,calendarUrl,reminderTimes,epoch,monthShift};
})();
