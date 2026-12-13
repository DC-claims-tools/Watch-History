
const PlannerRepeat=(()=>{
 const DEFAULT=[1440,720,240,120,60],MAX_OFFSET=10080,MAX_REMINDERS=20,dayMs=86400000;
 const modes=["none","daily","weekdays","weekly","monthly","yearly","custom"];
 function validDate(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const n=Date.parse(s+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s}
 function add(s,n){return new Date(Date.parse(s+"T00:00:00Z")+n*dayMs).toISOString().slice(0,10)}
 function weekday(s){return new Date(s+"T00:00:00Z").getUTCDay()}
 function minutes(v){if(v===undefined||v===null)return DEFAULT.slice();if(!Array.isArray(v)||v.length>MAX_REMINDERS||v.some(x=>!Number.isInteger(x)||x<0||x>MAX_OFFSET))throw Error("Choose up to 20 reminders, from now to 7 days before.");return [...new Set(v)].sort((a,b)=>b-a)}
 function label(m){if(m===0)return "At scheduled time";if(m%1440===0)return m/1440+" day"+(m===1440?"":"s")+" before";if(m%60===0)return m/60+" hour"+(m===60?"":"s")+" before";return m+" minute"+(m===1?"":"s")+" before"}
 function normalize(rule,date){
  const mode=String(rule?.mode||"none");if(!modes.includes(mode))throw Error("Invalid recurrence.");if(mode==="none")return null;if(!validDate(date))throw Error("Choose a valid first date.");
  const days=mode==="weekdays"?[1,2,3,4,5]:mode==="weekly"?[weekday(date)]:mode==="custom"?[...new Set(Array.isArray(rule.days)?rule.days:[])].sort((a,b)=>a-b):[];
  if(mode==="custom"&&(!days.length||days.some(d=>!Number.isInteger(d)||d<0||d>6)))throw Error("Choose at least one valid repeat day.");
  const end=String(rule.end||"never");if(!["never","date","count"].includes(end))throw Error("Choose how the recurrence ends.");
  const until=end==="date"?String(rule.until||""):"",count=end==="count"?Number(rule.count):0;
  if(end==="date"&&(!validDate(until)||until<date))throw Error("The end date must be on or after the first date.");
  if(end==="count"&&(!Number.isInteger(count)||count<1||count>10000))throw Error("Enter 1 to 10,000 occurrences.");
  return {mode,days,end,until,count};
 }
 function ordinal(rule,first,date){
  if(!rule||!validDate(first)||!validDate(date)||date<first)return 0;
  const delta=Math.round((Date.parse(date+"T00:00:00Z")-Date.parse(first+"T00:00:00Z"))/dayMs);
  if(rule.mode==="daily")return delta+1;
  if(["weekdays","weekly","custom"].includes(rule.mode)){
   if(!rule.days.includes(weekday(date)))return 0;const full=Math.floor(delta/7),tail=delta%7;let count=full*rule.days.length;
   for(let i=0;i<=tail;i++)if(rule.days.includes((weekday(first)+i)%7))count++;return count;
  }
  const [fy,fm,fd]=first.split("-").map(Number),[y,m,d]=date.split("-").map(Number);
  if(d!==fd||(rule.mode==="yearly"&&m!==fm))return 0;
  const gap=rule.mode==="monthly"?(y-fy)*12+m-fm:y-fy,step=rule.mode==="monthly"?1:12;let count=0;
  for(let i=0;i<=gap;i++){const ix=fy*12+fm-1+i*step,yy=Math.floor(ix/12),mm=ix%12+1;if(validDate(String(yy).padStart(4,"0")+"-"+String(mm).padStart(2,"0")+"-"+String(fd).padStart(2,"0")))count++}
  return count;
 }
 function occurs(rule,first,date){if(!rule)return date===first;const n=ordinal(rule,first,date);return n>0&&(rule.end!=="date"||date<=rule.until)&&(rule.end!=="count"||n<=rule.count)}
 function id(series,date){return series+"_"+date.replace(/-/g,"")}
 function description(rule){return rule?({daily:"Daily",weekdays:"Weekdays",weekly:"Weekly",monthly:"Monthly",yearly:"Yearly",custom:"Selected weekdays"})[rule.mode]:"Does not repeat"}
 return {DEFAULT,MAX_OFFSET,MAX_REMINDERS,validDate,add,weekday,minutes,label,normalize,occurs,id,description};
})();

window.PlannerRepeat=PlannerRepeat;
