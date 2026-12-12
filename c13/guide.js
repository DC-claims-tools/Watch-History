/* C13 Study Missions: independent learning UI. Uses the main app's existing local progress backup. */
"use strict";
const guideMissions=Array.isArray(window.C13GuideData)?window.C13GuideData:[];
const guideById=new Map(guideMissions.map(m=>[m.id,m]));
const guideCardKeys=new Set(guideMissions.flatMap(m=>m.indices.map(i=>m.topic+"-"+i)));
const guideDay=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
function freshGuide(){return {done:{},cards:{},position:null,goal:1,activity:{}}}
function validateGuide(input){
 const g=freshGuide();if(!input||typeof input!=="object")return g;
 if(input.done&&typeof input.done==="object")for(const [k,v] of Object.entries(input.done))if(guideById.has(k)&&typeof v==="string"&&Number.isFinite(Date.parse(v)))g.done[k]=v;
 if(input.cards&&typeof input.cards==="object")for(const [k,v] of Object.entries(input.cards))if(guideCardKeys.has(k)&&v&&typeof v==="object"&&Number.isFinite(v.due)&&Number.isInteger(v.level)&&v.level>=0&&v.level<=5)g.cards[k]={due:Math.max(0,v.due),level:v.level,seen:Math.min(100000,Math.max(1,Math.floor(Number(v.seen)||1)))};
 const p=input.position;if(p&&guideById.has(p.id)&&Number.isInteger(p.step)&&p.step>=0&&p.step<=5)g.position={id:p.id,step:p.step};
 if([1,3,5].includes(input.goal))g.goal=input.goal;
 if(input.activity&&typeof input.activity==="object")for(const [d,n] of Object.entries(input.activity).filter(([d,n])=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isInteger(n)&&n>=0&&n<=40).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,366))g.activity[d]=n;
 return g;
}
let guideScreen="map",guideTopic="all",guideId=null,guideStep=0,guideReveal=false,guideAnswer=null,guideOptions=[],guideMode="all",guideReviewList=[],guideReviewIndex=0,guideReviewReveal=false,guideReviewCount=0,guideFocus=false,guideEnd=0,guideMinutes=5,guideBreak=false,guideSpeech=null,guideLabChecks=[false,false,false,false,false],guideLabValues={damages:240000,occurrence:300000,aggregate:150000,deductible:10000,defence:25000};
const guideAccents=["#60cdb4","#90bfff","#f2c273","#bdadfa","#f1a8bb","#6ed3e2","#e5ae79","#82db9b","#aac4f0","#d4a4ee"];
const guideLabels=["The claims desk","The negligence trail","Defence detective","Quebec case files","Quebec rebuttals","The courtroom","Product investigator","Policy puzzle","Behind the policy","Future risk lab"];
function gState(){if(!data.guide)data.guide=freshGuide();return data.guide}
function gSave(){persist()}
function gCount(){return Object.keys(gState().done).length}
function gDue(){const s=gState();return Object.keys(s.cards).filter(k=>s.cards[k].due<=Date.now())}
function gUnseen(){const s=gState();return guideMissions.filter(m=>!s.done[m.id])}
function gToday(){return gState().activity[guideDay()]||0}
function gMoney(n){return "$"+Number(n).toLocaleString("en-CA",{maximumFractionDigits:0})}
function gMap(){gStopSpeech();guideScreen="map";guideFocus=false;renderGuide();window.scrollTo(0,0)}
function gFilter(v){guideTopic=v;renderGuide()}
function gGoal(n){gState().goal=n;gSave();renderGuide()}
function gResume(){const p=gState().position;if(p&&guideById.has(p.id)&&p.step<5)return gOpen(p.id,p.step);const next=gUnseen()[0];if(next)gOpen(next.id);else gStartReview("all")}
function gRandom(){const pool=gUnseen();const list=pool.length?pool:guideMissions;if(list.length)gOpen(list[Math.floor(Math.random()*list.length)].id)}
function gOpen(id,step=0){
 const m=guideById.get(id);if(!m)return;
 gStopSpeech();guideId=id;guideStep=Math.max(0,Math.min(5,step));guideReveal=false;guideAnswer=null;guideOptions=shuffle(m.options);
 guideScreen="mission";gState().position={id,step:guideStep};gSave();renderGuide();window.scrollTo(0,0)
}
function gMove(d){gStopSpeech();guideStep=Math.max(0,Math.min(4,guideStep+d));guideReveal=false;guideAnswer=null;gState().position={id:guideId,step:guideStep};gSave();renderGuide()}
function gFlip(){guideReveal=!guideReveal;renderGuide()}
function gRateCard(key,known){
 if(!guideCardKeys.has(key))return;
 const s=gState(),prev=s.cards[key],level=known?Math.min(5,(prev?.level||0)+1):0;
 const delay=known?[0,1,3,7,14,30][level]*86400000:300000;
 s.cards[key]={level,due:Date.now()+delay,seen:(prev?.seen||0)+1};gSave();
}
function gMissionRate(known){if(!guideReveal||guideStep<1||guideStep>3)return;const m=guideById.get(guideId);if(!m)return;gRateCard(m.topic+"-"+m.indices[guideStep-1],known);gMove(1)}
function gPick(i){if(guideStep!==4||guideAnswer!==null)return;const m=guideById.get(guideId),answer=guideOptions[i];if(!m||!m.options.includes(answer))return;guideAnswer=answer;renderGuide()}
function gRetry(){guideAnswer=null;guideOptions=shuffle(guideById.get(guideId).options);renderGuide()}
function gFinish(){
 const m=guideById.get(guideId);if(!m||guideStep!==4||guideAnswer!==m.answer)return;
 const s=gState();if(!s.done[m.id]){s.done[m.id]=new Date().toISOString();s.activity[guideDay()]=(s.activity[guideDay()]||0)+1;}
 guideStep=5;s.position={id:m.id,step:5};gSave();renderGuide();window.scrollTo(0,0)
}
function gNext(){const m=guideById.get(guideId),same=guideMissions.find(x=>x.topic===m.topic&&!gState().done[x.id]);const next=same||gUnseen()[0];if(next)gOpen(next.id);else gMap()}
function gStartReview(mode="due"){
 gStopSpeech();guideMode=mode;const s=gState();
 const due=gDue(),known=Object.keys(s.cards);
 const keys=mode==="all"?[...guideCardKeys]:mode==="weak"?known.filter(k=>s.cards[k].level===0):due;
 guideReviewList=shuffle(keys).slice(0,12);guideReviewIndex=0;guideReviewCount=0;guideReviewReveal=false;guideScreen="review";renderGuide();window.scrollTo(0,0)
}
function gReviewFlip(){guideReviewReveal=!guideReviewReveal;renderGuide()}
function gReviewRate(known){if(!guideReviewReveal)return;const key=guideReviewList[guideReviewIndex];if(!key)return;gRateCard(key,known);guideReviewCount++;guideReviewIndex++;guideReviewReveal=false;gStopSpeech();renderGuide()}
function gSpeech(text){
 if(!("speechSynthesis" in window)||typeof SpeechSynthesisUtterance==="undefined"){toast("Read aloud is unavailable in this browser.");return}
 gStopSpeech();try{const u=new SpeechSynthesisUtterance(text);u.lang="en-CA";u.rate=0.95;guideSpeech=u;window.speechSynthesis.speak(u)}catch{toast("Read aloud could not start.")}
}
function gStopSpeech(){if(guideSpeech){try{window.speechSynthesis.cancel()}catch{}guideSpeech=null}}
function gRead(){
 if(guideScreen==="mission"){const m=guideById.get(guideId);if(!m)return;
 if(guideStep===0)gSpeech(m.title+". "+m.story+" "+m.lesson+" Remember: "+m.cue);
 else if(guideStep<=3){const c=concepts[m.topic][m.indices[guideStep-1]];gSpeech(c[0]+(guideReveal?". "+c[1]+" Example: "+c[2]:""))}
 else if(guideStep===4)gSpeech(m.question+". "+guideOptions.map((x,i)=>String.fromCharCode(65+i)+". "+x).join(". ")+(guideAnswer!==null?". "+m.explanation:""));
 }else if(guideScreen==="review"){const key=guideReviewList[guideReviewIndex];if(key){const [t,i]=key.split("-").map(Number),c=concepts[t][i];gSpeech(c[0]+(guideReviewReveal?". "+c[1]+" Example: "+c[2]:""))}}
}
function gFocusToggle(){guideFocus=!guideFocus;renderGuide()}
function gTimerSet(n){guideMinutes=[3,5,10,15].includes(n)?n:5;renderGuide()}
function gTimerStart(){guideEnd=Date.now()+guideMinutes*60000;guideBreak=false;renderGuide()}
function gTimerStop(){guideEnd=0;guideBreak=false;renderGuide()}
function gBreakStart(){guideEnd=Date.now()+120000;guideBreak=true;renderGuide()}
function gTimerTick(){
 if(!guideEnd)return;
 const el=$("guideClock");
 if(Date.now()>=guideEnd){guideEnd=0;const wasBreak=guideBreak;guideBreak=false;if(view==="guide"){renderGuide();toast(wasBreak?"Break complete. Continue if you're ready.":"Focus session complete. Take a break or continue at your own pace.")}return}
 if(el)el.textContent=duration(Math.ceil((guideEnd-Date.now())/1000))
}
function gTimerHTML(){return '<div class="g-timer"><span class="g-timer-label">'+(guideBreak?'Break timer':'Optional focus timer')+'</span>'+(guideEnd?'<b id="guideClock">'+duration(Math.ceil((guideEnd-Date.now())/1000))+'</b><button class="ghost small-btn" onclick="gTimerStop()">Stop</button>':'<select aria-label="Focus duration" onchange="gTimerSet(+this.value)">'+[3,5,10,15].map(n=>'<option value="'+n+'" '+(n===guideMinutes?'selected':'')+'>'+n+' min</option>').join("")+'</select><button class="ghost small-btn" onclick="gTimerStart()">Start</button><button class="ghost small-btn" onclick="gBreakStart()">2-min break</button>')+'</div>'}
function gToolbar(){return '<div class="g-toolbar"><div class="row"><button class="ghost" onclick="gMap()">Study map</button><button class="ghost" onclick="gStartReview()">Review due ('+gDue().length+')</button><button class="ghost" onclick="gLab(\'negligence\')">Case lab</button><button class="ghost" onclick="gLab(\'limits\')">Coverage lab</button></div>'+gTimerHTML()+'</div>'}
function gProgress(n,d){return '<div class="g-progress" role="progressbar" aria-valuemin="0" aria-valuemax="'+d+'" aria-valuenow="'+Math.min(n,d)+'"><i style="width:'+pct(Math.min(n,d),d)+'%"></i></div>'}
function gCard(c,revealed,onclick){
 return '<button class="g-flip-card" aria-expanded="'+revealed+'" onclick="'+onclick+'"><span class="eyebrow">'+(revealed?'The explanation':'Say it in your own words')+'</span><strong>'+esc(c[0])+'</strong>'+(revealed?'<span class="g-definition">'+esc(c[1])+'</span><span class="g-example"><b>Example</b> '+esc(c[2])+'</span>':'<span class="muted">Think of a meaning or example before revealing.</span>')+'<small>'+(revealed?'Tap to hide':'Tap to reveal')+'</small></button>'
}
function renderGuide(){
 if(!guideMissions.length){app.innerHTML=heading("Study guide","The mission content could not load.")+'<div class="panel"><p>Refresh while online, or use the original reference notes.</p><button onclick="nav(\'topics\')">Reference notes</button></div>';return}
 const screen=guideScreen;app.innerHTML='<div class="guide-root'+(guideFocus?' g-focus':'')+'">'+gToolbar()+'<div id="guideBody"></div></div>';
 if(screen==="mission")gRenderMission();else if(screen==="review")gRenderReview();else if(screen==="lab-negligence")gRenderNegligence();else if(screen==="lab-limits")gRenderLimits();else gRenderMap();
 showStorage();
}
function gRenderMap(){
 const s=gState(),count=gCount(),due=gDue().length,goal=s.goal,today=gToday(),next=gUnseen()[0],p=s.position;
 $("guideBody").innerHTML='<section class="g-hero"><div><div class="eyebrow">C13 learning missions</div><h1>One small win at a time.</h1><p>Short insurance stories, memory cues, case decisions and recall cards. Start anywhere. No mandatory timer or penalty for taking a break.</p><div class="row"><button class="primary" onclick="gResume()">'+(p&&p.step<5?'Resume mission':next?'Start next mission':'Review concepts')+'</button><button class="ghost" onclick="gRandom()">Surprise me</button><button class="ghost" onclick="gStartReview(\'all\')">Quick recall</button></div></div><div class="g-hero-progress"><div class="g-ring" style="--progress:'+pct(count,guideMissions.length)+'%"><div><strong>'+pct(count,guideMissions.length)+'%</strong><small>mission progress</small></div></div><div><b>'+count+' / '+guideMissions.length+' missions</b><small>'+count*30+' XP earned · no lost XP</small></div></div></section>'+
 '<div class="g-stat-grid"><div class="panel"><span class="eyebrow">Today</span><h2>'+today+' / '+goal+' missions</h2>'+gProgress(today,goal)+'<label class="g-goal">Daily goal <select aria-label="Daily mission goal" onchange="gGoal(+this.value)">'+[1,3,5].map(n=>'<option value="'+n+'" '+(n===goal?'selected':'')+'>'+n+'</option>').join("")+'</select></label></div><div class="panel"><span class="eyebrow">Recall deck</span><h2>'+Object.keys(s.cards).length+' / 120 seen</h2><small>'+due+' due for review</small><button class="ghost small-btn" onclick="gStartReview()">Review due</button></div><div class="panel"><span class="eyebrow">Practice playground</span><h2>2 interactive labs</h2><small>Test how facts and limits affect a claim.</small><div class="row"><button class="ghost small-btn" onclick="gLab(\'negligence\')">Negligence</button><button class="ghost small-btn" onclick="gLab(\'limits\')">CGL limits</button></div></div></div>'+
 '<div class="between g-map-heading"><div><h2>Choose a chapter</h2><small>4 missions per topic · roughly 3–6 minutes each</small></div><select aria-label="Filter missions" onchange="gFilter(this.value)"><option value="all" '+(guideTopic==="all"?'selected':'')+'>All topics</option><option value="unfinished" '+(guideTopic==="unfinished"?'selected':'')+'>Unfinished</option>'+topics.map((t,i)=>'<option value="'+i+'" '+(guideTopic===String(i)?'selected':'')+'>'+esc(t[0])+'</option>').join("")+'</select></div>'+
 '<div class="g-topic-map">'+topics.map((t,i)=>{const all=guideMissions.filter(m=>m.topic===i),done=all.filter(m=>s.done[m.id]).length,show=guideTopic==="unfinished"?all.filter(m=>!s.done[m.id]):all;if(guideTopic!=="all"&&guideTopic!=="unfinished"&&guideTopic!==String(i)||!show.length)return "";
 return '<section class="g-world" style="--chapter:'+guideAccents[i]+'"><div class="g-world-head"><span class="g-world-number">'+String(i+1).padStart(2,"0")+'</span><div><h2>'+esc(guideLabels[i])+'</h2><small>'+esc(t[0])+'</small></div><span class="g-complete">'+done+'/4</span></div>'+gProgress(done,4)+'<div class="g-missions">'+show.map(m=>'<button class="g-mission-tile '+(s.done[m.id]?'g-done':'')+'" data-id="'+m.id+'" onclick="gOpen(this.dataset.id)"><span class="g-node">'+(s.done[m.id]?'OK':String(guideMissions.indexOf(m)%4+1).padStart(2,"0"))+'</span><span><b>'+esc(m.title)+'</b><small>3 concepts · 1 case</small></span><span class="g-node-end">'+(s.done[m.id]?'Review':'Start')+' ›</span></button>').join("")+'</div></section>'
 }).join("")+'</div><div class="panel g-note"><b>Keep your textbook handy.</b> These missions cover all ten public C13 topic areas and the 120 concepts in your existing study bank. They are original study aids, not official course chapters or exam questions. <a href="https://www.insuranceinstitute.ca/en/Courses/CIP/C13" target="_blank" rel="noopener">Official course outline</a> · <button class="ghost small-btn" onclick="nav(\'topics\')">Open reference notes</button></div>';
}
function gRenderMission(){
 const m=guideById.get(guideId);if(!m){gMap();return}
 const done=!!gState().done[m.id],labels=["Story","Concept 1","Concept 2","Concept 3","Case","Finish"],step=guideStep;
 let body="";
 if(step===0)body='<div class="g-story"><span class="eyebrow">Case opening</span><h2>'+esc(m.story)+'</h2></div><div class="g-learn"><span class="eyebrow">What you need to know</span><p>'+esc(m.lesson)+'</p></div><div class="g-memory"><span class="eyebrow">Memory cue</span><strong>'+esc(m.cue)+'</strong></div><div class="row"><button class="primary" onclick="gMove(1)">Learn the three concepts</button></div>';
 else if(step<=3){const c=concepts[m.topic][m.indices[step-1]];body='<p class="muted">Concept '+step+' of 3. Try recalling it before looking at the answer.</p>'+gCard(c,guideReveal,"gFlip()")+(guideReveal?'<div class="row g-rating"><button class="ghost" onclick="gMissionRate(false)">Review again later</button><button class="primary" onclick="gMissionRate(true)">I know this</button></div>':'<button class="primary" onclick="gFlip()">Reveal explanation</button>')}
 else if(step===4)body='<div class="g-story"><span class="eyebrow">Your turn: make the decision</span><h2>'+esc(m.question)+'</h2></div><div class="g-choices">'+guideOptions.map((o,i)=>'<button class="g-choice '+(guideAnswer!==null?(o===m.answer?'g-correct':o===guideAnswer?'g-incorrect':''):'')+'" '+(guideAnswer!==null?'disabled':'')+' data-index="'+i+'" onclick="gPick(+this.dataset.index)"><span>'+String.fromCharCode(65+i)+'</span>'+esc(o)+'</button>').join("")+'</div>'+(guideAnswer!==null?'<div class="feedback '+(guideAnswer===m.answer?'success':'fail')+'" role="status"><strong>'+(guideAnswer===m.answer?'Correct — case solved.':'Not quite. Here is the distinction.')+'</strong><p>'+esc(m.explanation)+'</p></div><button class="primary" onclick="'+(guideAnswer===m.answer?'gFinish()':'gRetry()')+'">'+(guideAnswer===m.answer?'Complete mission':'Try another attempt')+'</button>':'<small>Choose the best answer. You can retry without losing progress.</small>');
 else body='<div class="g-win"><span class="eyebrow">Mission complete</span><h2>'+esc(m.title)+'</h2><div class="g-win-number">'+gCount()*30+' XP</div><small>'+gCount()+' of '+guideMissions.length+' missions completed</small><p>All three concepts and the case decision are available to review. Your progress is saved on this device.</p></div><div class="g-memory"><span class="eyebrow">Take this with you</span><strong>'+esc(m.cue)+'</strong></div><div class="row"><button class="primary" onclick="gNext()">Next unfinished mission</button><button class="ghost" onclick="gMap()">Study map</button><button class="ghost" onclick="gBreakStart()">Take a 2-min break</button><button class="ghost" data-topic="'+m.topic+'" onclick="startTopic(+this.dataset.topic)">Practice this topic</button></div>';
 $("guideBody").innerHTML='<div class="g-mission" style="--chapter:'+guideAccents[m.topic]+'"><div class="g-mission-top"><div><div class="eyebrow">Topic '+(m.topic+1)+' / '+topics.length+' · '+esc(topics[m.topic][0])+'</div><h1>'+esc(m.title)+'</h1>'+(done&&step<5?'<small>Previously completed · reviewing</small>':'')+'</div><div class="row"><button class="ghost small-btn" onclick="gRead()" '+(step===5?'hidden':'')+'>Read aloud</button><button class="ghost small-btn" onclick="gStopSpeech()" '+(step===5?'hidden':'')+'>Stop audio</button><button class="ghost small-btn" onclick="gFocusToggle()">'+(guideFocus?'Exit focus':'Focus mode')+'</button></div></div><div class="g-steps">'+labels.map((x,i)=>'<span class="'+(i===step?'g-current':i<step?'g-past':'')+'">'+esc(x)+'</span>').join("")+'</div>'+gProgress(step,5)+'<section class="panel g-lesson">'+body+'</section><div class="between g-footer"><button class="ghost" onclick="'+(step===0||step===5?'gMap()':'gMove(-1)')+'">'+(step===0||step===5?'Study map':'Previous step')+'</button><small>'+(step===5?'Completed':'Step '+(step+1)+' of 5 · progress saved')+'</small><button class="ghost" onclick="gMap()">Save & exit</button></div></div>';
}
function gRenderReview(){
 const key=guideReviewList[guideReviewIndex],s=gState();
 if(!key){$("guideBody").innerHTML='<div class="g-mission"><section class="panel g-lesson"><h1>'+ (guideReviewCount?'Review complete':'Pick your recall deck')+'</h1><p class="muted">'+(guideReviewCount?guideReviewCount+' cards reviewed. Difficult concepts will return sooner.':guideMode==="due"?'No cards are due right now. You can learn another mission or choose any deck.':'No matching cards in this deck yet.')+'</p><div class="row"><button class="primary" onclick="gStartReview(\'all\')">Random 12 cards</button><button class="ghost" onclick="gStartReview(\'weak\')">Difficult cards</button><button class="ghost" onclick="gMap()">Study map</button></div></section></div>';return}
 const [t,i]=key.split("-").map(Number),c=concepts[t][i];
 $("guideBody").innerHTML='<div class="g-mission"><div class="between"><div><div class="eyebrow">Quick recall</div><h1>Card '+(guideReviewIndex+1)+' / '+guideReviewList.length+'</h1><small>'+esc(topics[t][0])+'</small></div><div class="row"><button class="ghost small-btn" onclick="gRead()">Read aloud</button><button class="ghost small-btn" onclick="gStopSpeech()">Stop audio</button></div></div>'+gProgress(guideReviewIndex,guideReviewList.length)+'<section class="panel g-lesson">'+gCard(c,guideReviewReveal,"gReviewFlip()")+(guideReviewReveal?'<div class="row g-rating"><button class="ghost" onclick="gReviewRate(false)">Needs another review</button><button class="primary" onclick="gReviewRate(true)">I remembered</button></div>':'<button class="primary" onclick="gReviewFlip()">Reveal answer</button>')+'</section><div class="row"><button class="ghost" onclick="gMap()">Finish for now</button></div></div>';
}
function gLab(name){gStopSpeech();guideScreen="lab-"+name;guideFocus=false;renderGuide();window.scrollTo(0,0)}
function gCheck(i,v){if(i>=0&&i<5)guideLabChecks[i]=!!v;gNegResult()}
function gNegResult(){
 const labels=["Duty of care","Breach of the applicable standard","Factual causation","Legal causation / remoteness","Actual damage"];
 const missing=labels.filter((x,i)=>!guideLabChecks[i]);
 $("gNegChain").innerHTML=labels.map((x,i)=>'<div class="g-chain-node '+(guideLabChecks[i]?'established':'')+'"><small>'+String(i+1).padStart(2,"0")+'</small><b>'+x+'</b><small>'+(guideLabChecks[i]?'Established':'Not established')+'</small></div>').join("");
 $("gNegResult").innerHTML='<strong>'+(!missing.length?'The basic negligence elements are established in this exercise.':'The negligence chain is incomplete.')+'</strong><p>'+(!missing.length?'Now assess any applicable defences, damages and the actual insurance coverage separately.':'Still missing: '+esc(missing.join(", "))+'. A breach or accident alone is not enough.')+'</p>';
}
function gRenderNegligence(){
 const facts=["The store owes the shopper a recognized duty of care.","An unreasonable inspection failure breached the applicable standard.","The fall would not have occurred but for that failure.","The kind of injury falls within the legal scope of responsibility.","The shopper suffered proven bodily injury."];
 $("guideBody").innerHTML='<div class="g-mission g-lab"><div class="eyebrow">Case lab 01 · Common law</div><h1>Build the negligence chain</h1><p class="muted">Imagine a shopper slips on a wet floor. Toggle each fact on or off and see what happens to the liability analysis. Treat checked facts as established and unchecked facts as not established.</p><section class="panel g-lesson"><div id="gNegChain" class="g-chain"></div><div class="g-fact-list">'+facts.map((f,i)=>'<label class="check-tile"><input type="checkbox" '+(guideLabChecks[i]?'checked':'')+' data-index="'+i+'" onchange="gCheck(+this.dataset.index,this.checked)"><span>'+esc(f)+'</span></label>').join("")+'</div><div class="feedback" id="gNegResult" role="status"></div><button class="ghost" onclick="guideLabChecks=[false,false,false,false,false];gRenderNegligence()">Reset evidence</button></section><button class="ghost" onclick="gMap()">Back to missions</button></div>';gNegResult()
}
function gLimitCalc(v){const after=Math.max(0,v.damages-v.deductible),pay=Math.min(after,v.occurrence,v.aggregate);return {after,pay,total:pay+v.defence}}
function gLimitChange(k,v){if(!(k in guideLabValues))return;guideLabValues[k]=Math.max(0,Math.min(1000000,Math.round(Number(v)||0)));const el=$("gValue-"+k);if(el)el.textContent=gMoney(guideLabValues[k]);gLimitResult()}
function gLimitResult(){
 const v=guideLabValues,r=gLimitCalc(v),max=Math.max(1,r.after,v.occurrence,v.aggregate);
 $("gLimitBars").innerHTML=[["After deductible",r.after],["Occurrence cap",v.occurrence],["Remaining aggregate",v.aggregate]].map(([name,n])=>'<div class="g-limit-bar"><span>'+name+'</span><b>'+gMoney(n)+'</b>'+gProgress(n,max)+'</div>').join("");
 $("gLimitResult").innerHTML='<div class="g-result-grid"><div><small>Covered damages payment</small><strong>'+gMoney(r.pay)+'</strong></div><div><small>Separate defence</small><strong>'+gMoney(v.defence)+'</strong></div><div><small>Total insurer payment</small><strong>'+gMoney(r.total)+'</strong></div></div><p class="muted">'+gMoney(v.damages)+' − '+gMoney(v.deductible)+' (not below zero), capped by the smaller applicable limit, plus separately payable defence.</p>';
}
function gRenderLimits(){
 const v=guideLabValues,fields=[["damages","Covered damages",500000],["occurrence","Each-occurrence limit",500000],["aggregate","Remaining applicable aggregate",500000],["deductible","Deductible before limits",50000],["defence","Defence outside limits",100000]];
 $("guideBody").innerHTML='<div class="g-mission g-lab"><div class="eyebrow">Case lab 02 · CGL</div><h1>Play with the policy limits</h1><p class="muted">Move the sliders. This hypothetical policy deducts the stated amount before limits and pays defence outside both damages limits. Other real-world terms can differ.</p><div class="g-lab-grid"><section class="panel g-lesson"><h2>Claim inputs</h2>'+fields.map(([key,name,max])=>'<label class="g-slider"><span>'+name+'</span><b id="gValue-'+key+'">'+gMoney(v[key])+'</b><input type="range" min="0" max="'+max+'" step="5000" value="'+v[key]+'" data-key="'+key+'" oninput="gLimitChange(this.dataset.key,this.value)"></label>').join("")+'<button class="ghost" onclick="guideLabValues={damages:240000,occurrence:300000,aggregate:150000,deductible:10000,defence:25000};gRenderLimits()">Reset example</button></section><section class="panel g-lesson"><h2>Follow the money</h2><div id="gLimitBars"></div><div class="g-memory" id="gLimitResult" role="status"></div></section></div><button class="ghost" onclick="gMap()">Back to missions</button></div>';gLimitResult()
}
