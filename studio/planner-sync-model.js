/* Shared allow-list for planner synchronization. No private notes, location, journal or credentials. */
const PlannerSyncModel=(()=>{
 const allowed=(v,a,f)=>a.includes(v)?v:f;
 const idOK=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
 function project(x,Q){
  if(!x||!idOK(x.id)||typeof x.title!=="string"||!x.title.trim()||x.title.length>500||!Q.validDate(x.date))throw Error("A synchronized item needs a valid identifier, date and title (up to 500 characters).");
  const kind=x.kind==="Appointment"?"Appointment":"Task",time=String(x.time||""),zone=String(x.zone||"UTC");
  if(time&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)||kind==="Appointment"&&!time||!/^[A-Za-z0-9_+\/-]{1,80}$/.test(zone))throw Error("Invalid item time or time zone.");
  const start=time?Date.parse(x.startAt):NaN;
  if(time&&!Number.isFinite(start))throw Error("A timed item needs a valid scheduled start. Edit and save it first.");
  const recurrence=Q.normalize(x.recurrence,x.date),states=Object.create(null);
  if(recurrence){
   if(!time)throw Error("Recurring items require a time.");
   const dates=Object.keys(x.occurrenceStates||{}).sort();
   if(dates.length>365)throw Error("A recurring item can synchronize up to 365 recorded occurrence states. Your local data remains unchanged.");
   for(const d of dates){const v=x.occurrenceStates[d];if(Q.validDate(d)&&["done","skip"].includes(v))states[d]=v}
  }
  return {id:x.id,title:x.title.trim(),kind,date:x.date,time,startAt:time?new Date(start).toISOString():"",zone,duration:Math.max(5,Math.min(1440,Math.round(Number(x.duration)||60))),category:allowed(x.category,["Personal","Appointment","Study","Fitness","Career","Errands","Project","Other"],"Personal"),priority:allowed(x.priority,["Normal","High","Low"],"Normal"),status:recurrence?"Planned":allowed(x.status,["Planned","In progress","Done"],"Planned"),recurrence,paused:!!(recurrence&&x.paused),emailReminders:x.emailReminders==="No"?"No":"Yes",reminderMinutes:Q.minutes(x.reminderMinutes),occurrenceStates:states};
 }
 const canonical=x=>x===null?null:JSON.stringify(x);
 function schedule(x){return x?JSON.stringify([x.title,x.date,x.time,x.startAt,x.zone,x.recurrence,x.paused,x.emailReminders,x.reminderMinutes,x.status==="Done"]):null}
 return {project,canonical,schedule,idOK};
})();

window.PlannerSyncModel=PlannerSyncModel;
