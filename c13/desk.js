/* Case Desk: one short, interactive C13 learning scene at a time. */
"use strict";
const deskCases=Array.isArray(window.C13CaseDesk)?window.C13CaseDesk:[];
const deskById=new Map(deskCases.map(c=>[c.id,c]));
const deskSteps=new Map(deskCases.flatMap(c=>c.steps.map((s,i)=>[s.id,{caseId:c.id,index:i,step:s}])));
const deskPalette=["#78dac7","#8cbdf9","#efbf70","#b6a4f6","#e6a0be","#77cfe0","#e2aa79","#88dba1","#a4bbee","#d3a3e8"];
const deskArtPaths={
 property:'<path d="M9 44V24l19-15 19 15v20H9Z"/><path d="M22 44V32h12v12M5 49c5-4 9-4 14 0s9 4 14 0 9-4 14 0 9 4 14 0M9 20l19-15 19 15"/>',
 premises:'<path d="M7 45h50M15 45l10-27h14l10 27M22 34h20M29 25h6"/><circle cx="32" cy="12" r="3"/><path d="M32 29v5m0 3v1"/>',
 product:'<path d="m10 19 22-12 22 12v26L32 57 10 45V19Z M10 19l22 12 22-12M32 31v26M21 13l22 12"/><path d="m39 41 4 4 8-10"/>',
 court:'<path d="M8 21 32 8l24 13H8Zm5 6v20m12-20v20m14-20v20m12-20v20M8 48h48v7H8z"/><path d="M4 55h56"/>',
 document:'<path d="M15 6h24l11 11v41H15zM39 6v12h11M22 27h21M22 34h21M22 41h13"/><circle cx="43" cy="46" r="8"/><path d="m48 52 6 6"/>',
 contract:'<path d="M14 8h30l7 7v41H14V8Zm30 0v8h7M21 24h22M21 31h22M21 38h12"/><path d="m32 49 5 5 10-12"/>',
 weather:'<path d="M16 34a10 10 0 1 1 1-20 15 15 0 0 1 28 5 8 8 0 0 1 2 15H16ZM19 42l-4 8m17-8-4 8m17-8-4 8"/><path d="M7 57h50"/>',
 policy:'<path d="M32 6 53 14v17c0 13-9 22-21 28C20 53 11 44 11 31V14L32 6Z"/><path d="M23 26h18M23 34h18M23 42h11"/>',
 digital:'<rect x="7" y="10" width="50" height="34" rx="4"/><path d="M32 44v10M19 54h26M14 17h36M24 28l-6 5 6 5m16-10 6 5-6 5m-5-13-6 16"/>'
};
const deskInitial=()=>({active:null,runs:{},solved:{},mistakes:{},paused:false});
function deskValidChoice(step,a,complete=false){
 if(!Array.isArray(a)||new Set(a).size!==a.length||!a.every(i=>Number.isInteger(i)&&i>=0&&i<step.options.length))return false;
 const max=step.kind==="pick"?1:step.correct.length;
 return a.length<=max&&(!complete||a.length===max)
}
function deskRight(step,a){
 if(!deskValidChoice(step,a,true))return false;
 return step.kind==="order"?a.every((n,i)=>n===step.correct[i]):step.correct.every(n=>a.includes(n))
}
function deskPermutation(step,a){return Array.isArray(a)&&a.length===step.options.length&&new Set(a).size===a.length&&a.every(i=>Number.isInteger(i)&&i>=0&&i<a.length)}
function deskNewRun(c){return {step:0,answers:[],draft:[],orders:c.steps.map(s=>shuffle(s.options.map((_,i)=>i)))}}
function validateDesk(input){
 const d=deskInitial();if(!input||typeof input!=="object")return d;
 if(deskById.has(input.active))d.active=input.active;
 d.paused=input.paused===true;
 for(const [id,value] of Object.entries(input.runs||{})){
  const c=deskById.get(id);if(!c||!value||!Array.isArray(value.answers)||!Array.isArray(value.orders)||!Number.isInteger(value.step)||value.step<0||value.step>c.steps.length)continue;
  const n=c.steps.length,step=value.step,a=value.answers;
  if(a.length<step||a.length>Math.min(n,step+1)||!a.every((answer,i)=>deskValidChoice(c.steps[i],answer,true)))continue;
  const orders=c.steps.map((s,i)=>deskPermutation(s,value.orders[i])?[...value.orders[i]]:s.options.map((_,j)=>j));
  const draft=step<n&&deskValidChoice(c.steps[step],value.draft)?[...value.draft]:[];
  d.runs[id]={step,answers:a.map(x=>[...x]),orders,draft};
 }
 for(const [id,v] of Object.entries(input.solved||{}))if(deskById.has(id)&&v&&typeof v.at==="string"&&Number.isFinite(Date.parse(v.at))&&Number.isInteger(v.first)&&v.first>=0&&v.first<=deskById.get(id).steps.length)d.solved[id]={at:v.at,first:v.first};
 for(const [id,v] of Object.entries(input.mistakes||{}))if(v===true&&deskSteps.has(id))d.mistakes[id]=true;
 return d;
}
let deskPage="case",deskFilter="all";
function dState(){if(!data.desk)data.desk=deskInitial();return data.desk}
function dSave(){persist()}
function dSolved(){return Object.keys(dState().solved).length}
function dMissed(){return Object.keys(dState().mistakes).length}
function dCaseMissed(c){return c.steps.filter(s=>dState().mistakes[s.id]).length}
function dNextCase(){
 const d=dState(),start=deskCases.findIndex(c=>c.id===d.active);
 const ordered=deskCases.slice(start+1).concat(deskCases.slice(0,start+1));
 return ordered.find(c=>!d.solved[c.id])||ordered.find(c=>dCaseMissed(c)>0)||ordered[0];
}
function dCurrent(){
 const d=dState();let c=deskById.get(d.active);
 if(!c){c=deskCases.find(x=>!d.solved[x.id])||deskCases[0];if(!c)return null;d.active=c.id}
 if(!d.runs[c.id]){d.runs[c.id]=deskNewRun(c);dSave()}
 return {c,r:d.runs[c.id]};
}
function dStop(){if(typeof gStopSpeech==="function")gStopSpeech()}
function dRead(){
 if(typeof gSpeech!=="function")return toast("Read aloud is unavailable.");
 const x=dCurrent();if(!x)return;const {c,r}=x;
 if(r.step===c.steps.length){gSpeech(c.outcome);return}
 const s=c.steps[r.step],answer=r.answers[r.step];
 const text=(r.step===0?c.opening+". ":"")+s.clue+" "+s.prompt+" "+r.orders[r.step].map((i,j)=>(j+1)+". "+s.options[i]).join(". ")+(answer?". "+s.explain:"");
 gSpeech(text);
}
function dOpen(id,replay=false){
 const c=deskById.get(id);if(!c)return;
 dStop();const d=dState();d.active=id;d.paused=false;
 if(replay||!d.runs[id])d.runs[id]=deskNewRun(c);
 deskPage="case";dSave();renderDesk();window.scrollTo(0,0)
}
function dNext(){const c=dNextCase();if(c)dOpen(c.id,!!dState().solved[c.id]&&(!dState().runs[c.id]||dState().runs[c.id].step===c.steps.length))}
function dLibrary(){dStop();deskPage="library";renderDesk();window.scrollTo(0,0)}
function dFilter(v){deskFilter=v;renderDesk()}
function dContinue(){dState().paused=false;deskPage="case";dSave();renderDesk();window.scrollTo(0,0)}
function dPause(){dStop();dState().paused=true;deskPage="case";dSave();renderDesk();window.scrollTo(0,0)}
function dReview(){
 const c=deskCases.find(c=>dCaseMissed(c)>0);
 if(!c)return toast("No missed case decisions to review yet.");
 dOpen(c.id,dState().runs[c.id]?.step===c.steps.length)
}
function dGuide(){
 const x=dCurrent();if(!x||typeof gOpen!=="function")return nav("guide");
 const id=x.c.mission;dStop();nav("guide");gOpen(id,0)
}
function dChoose(i){
 const x=dCurrent();if(!x)return;
 const {c,r}=x,s=c.steps[r.step];if(!s||r.answers[r.step]||!Number.isInteger(i)||i<0||i>=s.options.length)return;
 if(s.kind==="pick"){r.draft=[i];dSubmit();return}
 if(s.kind==="order"){if(!r.draft.includes(i)&&r.draft.length<s.correct.length)r.draft.push(i)}
 else if(r.draft.includes(i))r.draft=r.draft.filter(n=>n!==i);
 else if(r.draft.length<s.correct.length)r.draft.push(i);
 else return toast("Choose only "+s.correct.length+" clues, or deselect one first.");
 dSave();renderDesk()
}
function dUndo(){const x=dCurrent();if(!x)return;const {c,r}=x;if(!c.steps[r.step]||r.answers[r.step])return;r.draft.pop();dSave();renderDesk()}
function dClear(){const x=dCurrent();if(!x)return;const {c,r}=x;if(!c.steps[r.step]||r.answers[r.step])return;r.draft=[];dSave();renderDesk()}
function dSubmit(){
 const x=dCurrent();if(!x)return;const {c,r}=x,s=c.steps[r.step];
 if(!s||r.answers[r.step]||!deskValidChoice(s,r.draft,true))return;
 const a=[...r.draft];r.answers.push(a);r.draft=[];
 if(deskRight(s,a))delete dState().mistakes[s.id];else dState().mistakes[s.id]=true;
 dSave();renderDesk();
 const el=$("deskFeedback");if(el){el.focus({preventScroll:true});el.scrollIntoView?.({block:"nearest",behavior:"instant"})}
}
function dAdvance(){
 const x=dCurrent();if(!x)return;const {c,r}=x;
 if(r.step>=c.steps.length||!r.answers[r.step])return;
 dStop();r.step++;r.draft=[];
 if(r.step===c.steps.length&&!dState().solved[c.id])dState().solved[c.id]={at:new Date().toISOString(),first:r.answers.filter((a,i)=>deskRight(c.steps[i],a)).length};
 dSave();renderDesk();window.scrollTo(0,0)
}
function dArt(c){
 return '<svg class="desk-art" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(deskArtPaths[c.art]||deskArtPaths.document)+'</svg>'
}
function dTop(){
 return '<div class="desk-top"><div class="desk-brand"><span class="desk-tag">CASE DESK</span><span class="desk-count">'+dSolved()+' / '+deskCases.length+' files closed</span></div><div class="desk-actions"><button class="ghost small-btn" onclick="dLibrary()">Case library</button><button class="ghost small-btn" onclick="nav(\'dashboard\')">Study tools</button></div></div>'
}
function dTimeline(c,r){
 return '<div class="desk-timeline" aria-label="Case progress">'+c.steps.map((s,i)=>'<div class="desk-beat '+(i===r.step?'current':i<r.step?'done':'')+'"><span>'+String(i+1).padStart(2,"0")+'</span><small>'+(i<r.step?'Investigated':i===r.step?'Current clue':'Sealed clue')+'</small></div>').join("")+'</div>'
}
function renderDesk(){
 if(!deskCases.length){app.innerHTML=heading("Case Desk","The case files couldn't load.")+'<div class="panel"><button onclick="nav(\'guide\')">Open original study guide</button><button onclick="nav(\'dashboard\')">Study dashboard</button></div>';return}
 if(deskPage==="library"){dRenderLibrary();showStorage();return}
 const x=dCurrent();if(!x)return;
 const {c,r}=x;
 app.innerHTML='<div class="desk-root" style="--desk-accent:'+deskPalette[c.topic]+'">'+dTop()+'<div id="deskScene"></div></div>';
 if(dState().paused){dRenderPause();showStorage();return}
 if(r.step===c.steps.length)dRenderDone(c,r);else dRenderStep(c,r);
 showStorage()
}
function dRenderStep(c,r){
 const s=c.steps[r.step],answer=r.answers[r.step],graded=!!answer,right=graded&&deskRight(s,answer),order=r.orders[r.step];
 const choiceText=s.kind==="multi"?"Select exactly "+s.correct.length+" clues.":s.kind==="order"?"Tap the steps in their correct order.":"Tap your decision.";
 let controls="";
 if(s.kind==="order"&&!graded)controls='<div class="desk-order-tray" aria-live="polite">'+s.correct.map((_,i)=>'<div><span>'+(i+1)+'</span>'+esc(r.draft[i]===undefined?"Choose a step":s.options[r.draft[i]])+'</div>').join("")+'</div>';
 const options=order.map((i,j)=>{
  const selected=graded?answer.includes(i):r.draft.includes(i),correct=graded&&s.correct.includes(i),orderSelected=s.kind==="order"&&r.draft.includes(i);
  const status=graded&&s.kind!=="order"?(correct?"is-right":selected?"is-wrong":""):selected?"is-selected":"";
  const marker=graded&&s.kind!=="order"?(correct?"Correct":selected?"Your pick":""):s.kind==="order"&&selected?"Step "+((graded?answer:r.draft).indexOf(i)+1):s.kind==="multi"&&selected?"Selected":"";
  return '<button class="desk-choice '+status+'" data-choice="'+i+'" onclick="dChoose(+this.dataset.choice)" '+(graded||orderSelected?'disabled':'')+' aria-pressed="'+selected+'"><span class="desk-key">'+(j+1)+'</span><span class="desk-option">'+esc(s.options[i])+'</span>'+(marker?'<span class="desk-marker">'+marker+'</span>':'')+'</button>'
 }).join("");
 const correctText=s.correct.map(i=>s.options[i]).join(s.kind==="order"?" → ":"; ");
 const response=graded?'<div tabindex="-1" role="status" id="deskFeedback" class="desk-feedback '+(right?'desk-right':'desk-learn')+'"><div class="desk-feedback-heading"><span class="desk-feedback-symbol">'+(right?'01':'?')+'</span><strong>'+(right?'You connected the clues.':'Plot twist — here is what matters.')+'</strong></div>'+(!right?'<p><b>Best answer:</b> '+esc(correctText)+'</p>':'')+'<p>'+esc(s.explain)+'</p></div><button class="primary desk-next" onclick="dAdvance()">'+(r.step===c.steps.length-1?'Close this case':'Reveal the next clue')+' <span aria-hidden="true">›</span></button>':s.kind!=="pick"?'<div class="desk-check-row"><button class="primary" onclick="dSubmit()" '+(r.draft.length!==s.correct.length?'disabled':'')+'>Check my decision</button><button class="ghost" onclick="dUndo()" '+(!r.draft.length?'disabled':'')+'>Undo</button><button class="ghost" onclick="dClear()" '+(!r.draft.length?'disabled':'')+'>Clear</button></div>':'';
 $("deskScene").innerHTML='<div class="desk-game"><section class="desk-file-head"><div class="desk-art-tile">'+dArt(c)+'</div><div class="desk-file-copy"><div class="desk-file-code">FILE '+c.id.split("-")[1]+' · '+esc(topics[c.topic][0])+'</div><h1>'+esc(c.title)+'</h1><p>'+esc(c.opening)+'</p></div></section>'+dTimeline(c,r)+'<section class="desk-decision"><div class="desk-evidence"><div class="desk-evidence-label"><span>CLUE '+(r.step+1)+'</span><b>'+esc(s.label)+'</b></div><p>'+esc(s.clue)+'</p></div><div class="desk-question"><h2>'+esc(s.prompt)+'</h2><small>'+esc(choiceText)+'</small></div>'+controls+'<div class="desk-choices">'+options+'</div>'+response+'</section><div class="desk-bottom"><div class="row"><button class="ghost small-btn" onclick="dRead()">Read aloud</button><button class="ghost small-btn" onclick="dStop()">Stop audio</button></div><small>Saved after each decision · no time limit</small><button class="ghost small-btn" onclick="dPause()">Stop for now</button></div></div>';
}
function dRenderDone(c,r){
 const score=r.answers.filter((a,i)=>deskRight(c.steps[i],a)).length,missed=dCaseMissed(c);
 const next=dNextCase();
 $("deskScene").innerHTML='<div class="desk-game"><section class="desk-end"><div class="desk-end-art">'+dArt(c)+'</div><span class="desk-tag">FILE CLOSED</span><h1>'+esc(c.title)+'</h1><p>'+esc(c.outcome)+'</p><div class="desk-result"><div><strong>'+score+'/'+c.steps.length+'</strong><small>Decisions correct this run</small></div><div><strong>'+dSolved()+'/'+deskCases.length+'</strong><small>Cases explored</small></div></div><details class="desk-recap"><summary>Show the three takeaways</summary>'+c.steps.map((s,i)=>'<div><span class="desk-recap-number">'+(i+1)+'</span><p>'+esc(s.explain)+'</p></div>').join("")+'</details><div class="desk-end-actions"><button class="primary desk-next" onclick="dNext()">'+(dSolved()===deskCases.length?'Play another case':'Open next case')+' <span aria-hidden="true">›</span></button>'+(next&&next.id!==c.id?'<small>Next up: '+esc(next.title)+'</small>':'')+'<button class="ghost" onclick="dPause()">Enough for now</button></div><div class="row desk-extra-actions">'+(missed?'<button class="ghost small-btn" data-id="'+c.id+'" onclick="dOpen(this.dataset.id,true)">Replay this case</button>':'')+'<button class="ghost small-btn" onclick="dGuide()">Explore the underlying lesson</button><button class="ghost small-btn" onclick="dLibrary()">All case files</button></div></section></div>';
}
function dRenderPause(){
 $("deskScene").innerHTML='<div class="desk-game"><section class="desk-end desk-pause"><span class="desk-tag">PROGRESS SAVED</span><h1>Pick it up whenever you want.</h1><p>You can leave now. Your case position and choices are saved on this device.</p><div class="desk-result"><div><strong>'+dSolved()+'</strong><small>Files closed</small></div><div><strong>'+dMissed()+'</strong><small>Decisions to revisit</small></div></div><button class="primary desk-next" onclick="dContinue()">Continue my case</button><div class="row"><button class="ghost" onclick="dLibrary()">Browse cases</button><button class="ghost" onclick="nav(\'dashboard\')">Study tools</button></div></section></div>'
}
function dRenderLibrary(){
 const d=dState(),cases=deskCases.filter(c=>deskFilter==="all"||deskFilter==="new"&&!d.solved[c.id]||deskFilter==="missed"&&dCaseMissed(c)>0||deskFilter===String(c.topic));
 app.innerHTML='<div class="desk-root">'+dTop()+'<div class="desk-library-head"><div><span class="desk-tag">THE ARCHIVE</span><h1>Choose a case file</h1><p class="muted">Each story has just three decisions. Start anywhere.</p></div><div class="row"><button class="primary" onclick="dContinue()">Continue case</button><button class="ghost" onclick="dReview()" '+(!dMissed()?'disabled':'')+'>Replay cases with mistakes ('+dMissed()+')</button></div></div><select class="desk-filter" aria-label="Case filter" onchange="dFilter(this.value)"><option value="all">All case files</option><option value="new">Not yet closed</option><option value="missed">Needs review</option>'+topics.map((t,i)=>'<option value="'+i+'">'+esc(t[0])+'</option>').join("")+'</select><div class="desk-library">'+cases.map(c=>{
  const run=d.runs[c.id],solved=!!d.solved[c.id],status=run&&run.step<c.steps.length?"In progress":solved?"Closed":"New case";
  return '<article class="desk-library-card" style="--desk-accent:'+deskPalette[c.topic]+'"><div class="desk-library-meta"><div class="desk-art-tile">'+dArt(c)+'</div><div><small>FILE '+c.id.split("-")[1]+' · '+esc(status)+'</small><b>'+esc(topics[c.topic][0])+'</b></div></div><h2>'+esc(c.title)+'</h2><p>'+esc(c.opening)+'</p><div class="desk-library-footer"><small>'+ (dCaseMissed(c)?dCaseMissed(c)+' decision(s) to revisit':run&&run.step<c.steps.length?run.step+' / 3 clues investigated':'3 short decisions')+'</small><button data-id="'+c.id+'" onclick="dOpen(this.dataset.id,'+(solved&&(!run||run.step===c.steps.length)?'true':'false')+')">'+(run&&run.step<c.steps.length?'Resume':solved?'Replay':'Open file')+'</button></div></article>'
 }).join("")+'</div>'+(!cases.length?'<div class="empty">No cases match this filter.</div>':'')+'<p class="notice">Original fictional teaching cases based on the existing C13 study guide, not official exam questions. Hypothetical coverage terms apply only to their examples.</p></div>';
 $("app").querySelector(".desk-filter").value=deskFilter;
}
function dKeyboard(e){
 if(view!=="desk"||deskPage==="library"||dState().paused||e.altKey||e.ctrlKey||e.metaKey||e.repeat||["INPUT","TEXTAREA","SELECT","BUTTON","A"].includes(document.activeElement?.tagName))return;
 const x=dCurrent();if(!x)return;const {c,r}=x,s=c.steps[r.step];if(!s)return;
 if(/^[1-4]$/.test(e.key)&&!r.answers[r.step]){const i=r.orders[r.step][Number(e.key)-1];if(i!==undefined){e.preventDefault();dChoose(i)}}
 else if(e.key==="Enter"){if(r.answers[r.step]){e.preventDefault();dAdvance()}else if(deskValidChoice(s,r.draft,true)){e.preventDefault();dSubmit()}}
}
