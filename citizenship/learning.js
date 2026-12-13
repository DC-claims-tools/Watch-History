/* Citizenship learning workspace. Data stays on this browser. */
"use strict";
const learningKey="canada-citizenship-learning-v1";
const blankLearning=()=>({practice:{},flash:{},bookmarks:{},activity:{}});
let learning=blankLearning();
try{
 const data=JSON.parse(localStorage.getItem(learningKey));
 if(data&&typeof data==="object")for(const k of Object.keys(learning))
  if(data[k]&&typeof data[k]==="object"&&!Array.isArray(data[k]))learning[k]=data[k];
}catch{}
let learnPage="",learnPracticeSession=null,learnFlashSession=null,learnNotesLimit=18,learnNotebookLimit=18,learnNotebookMode="mistakes";
const DAY=86400000;
function learnSave(){try{localStorage.setItem(learningKey,JSON.stringify(learning))}catch{}}
function learnDay(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function learnToday(){const a=learning.activity[learnDay()];return a||{questions:[],cards:[],sections:[]}}
function learnActivity(kind,id){const day=learnDay(),a=learning.activity[day]||={questions:[],cards:[],sections:[]};if(!Array.isArray(a[kind]))a[kind]=[];if(!a[kind].includes(id))a[kind].push(id);learnSave()}
function learnTopics(){return [...new Set(all.map(q=>q.topic))]}
function learnValidId(id){return Number.isInteger(id)&&id>=0&&id<all.length}
function learnSetNav(page){learnPage=page;document.querySelectorAll?.("[data-learn-nav]").forEach(el=>{const on=el.dataset.learnNav===page;el.classList.toggle("nav-active",on);if(on)el.setAttribute("aria-current","page");else el.removeAttribute("aria-current")})}
function learnLeave(page){timerStop();active=saved.active;learnSetNav(page);window.scrollTo(0,0)}
function learnSnapshot(){
 const latest=new Map();
 function add(id,correct,at,source){if(!learnValidId(id))return;const prev=latest.get(id);if(!prev||at>=prev.at)latest.set(id,{correct:!!correct,at,source})}
 saved.history.forEach((attempt,index)=>{
  if(!Array.isArray(attempt.ids))return;
  const at=Date.parse(attempt.date)||index+1;
  attempt.ids.forEach((id,i)=>{if(learnValidId(id))add(id,attempt.answers?.[i]===all[id].answer,at,"exam")});
 });
 for(const [id,r] of Object.entries(learning.practice))if(r&&typeof r.correct==="boolean")add(Number(id),r.correct,Number(r.at)||0,"practice");
 const groups=learnTopics().map((name,i)=>({name,i,ids:[],seen:0,correct:0,missed:0}));
 const groupMap=new Map(groups.map(x=>[x.name,x]));
 all.forEach((q,id)=>{const g=groupMap.get(q.topic);g.ids.push(id);const r=latest.get(id);if(r){g.seen++;if(r.correct)g.correct++;else g.missed++}});
 const correct=[...latest.values()].filter(x=>x.correct).length;
 const misses=[...latest].filter(([,r])=>!r.correct).map(([id])=>id);
 return {latest,groups,correct,seen:latest.size,misses,untested:all.length-latest.size};
}
function learnDue(){const now=Date.now();return Object.keys(learning.flash).map(Number).filter(id=>learnValidId(id)&&Number(learning.flash[id]?.due)<=now).sort((a,b)=>learning.flash[a].due-learning.flash[b].due)}
function learnNewCards(){return all.map((_,id)=>id).filter(id=>!learning.flash[id])}
function learnBookmarks(){return Object.keys(learning.bookmarks).map(Number).filter(id=>learnValidId(id)&&learning.bookmarks[id])}
function learnPercent(n,d){return d?Math.round(100*n/d):0}
function learnBar(n,d,kind=""){return '<div class="learn-bar '+kind+'"><i style="width:'+learnPercent(n,d)+'%"></i></div>'}
function learnBadge(text,kind=""){return '<span class="learn-badge '+kind+'">'+esc(text)+'</span>'}
function learnTop(label,title,subtitle,extra=""){return '<div class="learn-page-head"><div><div class="eyebrow">'+esc(label)+'</div><h1>'+esc(title)+'</h1><p class="muted">'+esc(subtitle)+'</p></div>'+extra+'</div>'}
function learnBookmarkButton(id){return '<button type="button" class="learn-bookmark '+(learning.bookmarks[id]?"is-saved":"")+'" data-learn-bookmark="'+id+'" aria-pressed="'+!!learning.bookmarks[id]+'" onclick="learnToggleBookmark('+id+')">'+(learning.bookmarks[id]?"Bookmarked":"Bookmark")+'</button>'}
function learnToggleBookmark(id){
 if(!learnValidId(id))return;
 if(learning.bookmarks[id])delete learning.bookmarks[id];else learning.bookmarks[id]=true;
 learnSave();
 document.querySelectorAll?.('[data-learn-bookmark="'+id+'"]').forEach(el=>{el.textContent=learning.bookmarks[id]?"Bookmarked":"Bookmark";el.classList.toggle("is-saved",!!learning.bookmarks[id]);el.setAttribute("aria-pressed",String(!!learning.bookmarks[id]))});
 if(learnPage==="notebook"&&learnNotebookMode==="bookmarks")learnNotebookResults();
}
function learnWeakest(s){const missed=s.groups.filter(g=>g.missed>0).sort((a,b)=>(b.missed/b.seen)-(a.missed/a.seen)||b.missed-a.missed);return missed[0]||[...s.groups].sort((a,b)=>a.seen/a.ids.length-b.seen/b.ids.length)[0]}
function learnTopicRows(s){return s.groups.map(g=>'<div class="learn-topic-row"><div><strong>'+esc(g.name)+'</strong><small>'+g.seen+' of '+g.ids.length+' questions assessed</small></div><div class="learn-topic-meter">'+learnBar(g.correct,g.seen,g.seen&&g.correct/g.seen<.75?"amber":"")+'<small>'+(g.seen?learnPercent(g.correct,g.seen)+'% correct':'Not assessed')+'</small></div><span class="learn-missed">'+g.missed+' missed</span><button onclick="learnStartPractice(\'topic\','+g.i+')">Practice</button></div>').join("")}
function learnHub(){
 learnLeave("dashboard");const s=learnSnapshot(),due=learnDue(),newCards=learnNewCards(),today=learnToday(),weak=learnWeakest(s);
 const passed=new Set(saved.history.filter(x=>x.score>=15).map(x=>x.test)).size;
 const checked=Object.values(studyProgress).filter(Boolean).length,sectionCount=guides.reduce((n,g)=>n+g.length,0);
 const dayRows=[["Review flashcards",today.cards?.length||0,10,"learnStartFlash('daily')"],["Answer practice questions",today.questions?.length||0,10,"learnStartPractice('mixed')"],["Study a guide section",today.sections?.length||0,1,"learnLibrary()"]];
 app.innerHTML=learnTop("CITIZENSHIP / LEARNING CENTRE","Learn. Recall. Master.","Build understanding, practise retrieval, revisit mistakes, then test yourself.",'<button class="primary" onclick="home()">Open all '+totalTests+' mock exams</button>')+
 '<section class="learn-overview"><div class="learn-metric"><small>Questions assessed</small><strong>'+s.seen+'<span> / '+all.length+'</span></strong>'+learnBar(s.seen,all.length)+'<small>Unique questions marked in exams or practice</small></div><div class="learn-metric"><small>Latest-answer accuracy</small><strong>'+(s.seen?learnPercent(s.correct,s.seen)+'%':"Not assessed")+'</strong>'+learnBar(s.correct,s.seen,s.seen&&s.correct/s.seen<.75?"amber":"")+'<small>'+s.correct+' correct · '+s.misses.length+' missed</small></div><div class="learn-metric"><small>Mock exams passed</small><strong>'+passed+'<span> / '+totalTests+'</span></strong>'+learnBar(passed,totalTests)+'<small>15/20 required in each mock exam</small></div><div class="learn-metric"><small>Study sections reviewed</small><strong>'+checked+'<span> / '+sectionCount+'</span></strong>'+learnBar(checked,sectionCount)+'<small>Self-marked reading checklist</small></div></section>'+
 (saved.active?'<div class="panel resume row spread"><div><strong>Mock test '+(saved.active.test+1)+' in progress</strong><p class="muted">Your attempt is saved. A timed exam continues counting down while you study.</p></div><button class="primary" onclick="resume()">Resume exam</button></div>':'')+
 '<section class="learn-main-grid"><div class="panel learn-plan"><div class="row spread"><h2>Today’s learning plan</h2><small>Resets each local calendar day</small></div>'+dayRows.map(([title,n,target,action])=>'<div class="learn-plan-row"><div class="learn-plan-icon '+(n>=target?"complete":"")+'">'+(n>=target?"&#10003;":'<span></span>')+'</div><div class="learn-plan-text"><strong>'+esc(title)+'</strong>'+learnBar(Math.min(n,target),target)+'</div><small>'+Math.min(n,target)+'/'+target+'</small><button onclick="'+action+'">'+(n>=target?"Continue":"Start")+'</button></div>').join("")+'<p class="learn-fine">Daily goals count distinct cards, questions and newly reviewed study sections. They are suggested targets, not requirements.</p></div><div class="panel learn-recommend"><div class="eyebrow">RECOMMENDED NEXT</div><h2>'+(s.misses.length?"Work on your weak spots":s.seen?"Keep building coverage":"Start with a mixed practice session")+'</h2><p>'+ (s.misses.length?esc(weak.name)+' has '+weak.missed+' missed questions in your latest results. Revisit these concepts and practise without a timer.':s.seen?"Explore topics you have not yet assessed, rather than repeatedly retaking familiar tests.":"Answer a few mixed questions to establish a baseline. Your topic recommendations will adapt as you learn.")+'</p><button class="primary" onclick="'+(s.misses.length?"learnStartPractice('topic',"+weak.i+")":"learnStartPractice('mixed')")+'">'+(s.misses.length?"Practice "+esc(weak.name):"Start mixed practice")+'</button><small>Based on marked answers, not a prediction of your official test result.</small></div></section>'+
 '<div class="section-head"><div><h2>Learning tools</h2><p class="muted">Choose a method depending on what you need to work on.</p></div></div><section class="learn-tools">'+
 '<article class="learn-tool"><span class="learn-tool-index">01 / UNDERSTAND</span><h3>Study library</h3><p>Search all '+sectionCount+' study sections by keyword or topic.</p><button class="study-button" onclick="learnLibrary()">Explore study material</button></article>'+
 '<article class="learn-tool"><span class="learn-tool-index">02 / RECALL</span><h3>Spaced repetition</h3><p>'+due.length+' cards due · '+newCards.length+' not yet reviewed. Recall before revealing the answer.</p><button class="study-button" onclick="learnFlashHub()">Open flashcards</button></article>'+
 '<article class="learn-tool"><span class="learn-tool-index">03 / APPLY</span><h3>Adaptive practice</h3><p>Questions prioritized by mistakes, unseen material and older correct answers.</p><button class="study-button" onclick="learnTopicsPage()">Practice by topic</button></article>'+
 '<article class="learn-tool"><span class="learn-tool-index">04 / CORRECT</span><h3>Mistake notebook</h3><p>'+s.misses.length+' unresolved missed items · '+learnBookmarks().length+' bookmarked.</p><button class="study-button" onclick="learnNotebook()">Review mistakes</button></article>'+
 '<article class="learn-tool"><span class="learn-tool-index">05 / TEST</span><h3>Exam simulation</h3><p>'+totalTests+' full-length exams with timed and untimed modes.</p><button class="study-button" onclick="home()">Browse mock exams</button></article></section>'+
 '<section class="panel learn-topics"><div class="row spread"><div><h2>Topic progress</h2><p class="muted">Accuracy uses the latest marked result for each question. Skipped submitted exam questions count as missed.</p></div><button onclick="learnTopicsPage()">All topic practice</button></div>'+learnTopicRows(s)+'</section>'+
 '<div class="source-note">Learning progress is saved in this browser. Flashcard ratings are self-assessments and do not count as graded answers. The figures reflect this practice bank, not your probability of passing the real IRCC exam.</div>';
}
function learnTopicsPage(){
 learnLeave("topics");const s=learnSnapshot();
 app.innerHTML=learnTop("PRACTICE / TARGETED LEARNING","Choose a subject","Work on one topic at a time, with immediate explanations. Practice results do not alter mock exam scores.",'<button class="primary" onclick="learnStartPractice(\'mixed\')">Mixed practice · up to 20</button>')+
 '<div class="learn-topic-grid">'+s.groups.map(g=>'<article class="learn-tool"><span class="learn-tool-index">TOPIC '+String(g.i+1).padStart(2,"0")+'</span><h3>'+esc(g.name)+'</h3><div class="row spread"><strong>'+(g.seen?learnPercent(g.correct,g.seen)+"% correct":"Not assessed")+'</strong><small>'+g.seen+'/'+g.ids.length+' assessed</small></div>'+learnBar(g.correct,g.seen,g.missed?"amber":"")+'<small>'+g.missed+' missed · '+(g.ids.length-g.seen)+' unassessed</small><div class="row learn-topic-actions"><button class="primary" onclick="learnStartPractice(\'topic\','+g.i+')">Practice 10</button><button onclick="learnStartFlash(\'topic\','+g.i+')">Flashcards</button></div></article>').join("")+'</div><p class="learn-fine">Practice prioritizes unresolved mistakes, unassessed questions and the oldest correct answers. When you have reviewed every question, practice will revisit material.</p>';
}
function learnPriority(ids,s){
 return shuffle([...new Set(ids)].filter(learnValidId)).sort((a,b)=>{
  const x=s.latest.get(a),y=s.latest.get(b),rank=r=>!r?1:r.correct?2:0;
  return rank(x)-rank(y)||(x?.at||0)-(y?.at||0);
 });
}
function learnStartPractice(kind="mixed",a=0,b=0){
 const s=learnSnapshot();let ids=[],label="Mixed practice",limit=20;
 if(kind==="topic"){const g=s.groups[a];if(!g)return;ids=g.ids;label=g.name;limit=10}
 else if(kind==="mistakes"){ids=s.misses;label="Mistake recovery"}
 else if(kind==="bookmarks"){ids=learnBookmarks();label="Bookmarked practice"}
 else if(kind==="guide"){const t=a,g=b;if(!guides[t]||!s.groups[g])return;const exclude=new Set(examIds(t));ids=s.groups[g].ids.filter(id=>!exclude.has(id));label=s.groups[g].name+" · related questions";limit=10}
 else if(kind==="exam"){if(!last)return;ids=last.ids.filter((id,i)=>last.answers[i]!==all[id].answer);label="Mock test "+(last.test+1)+" · missed questions"}
 else if(kind==="session"){ids=learnPracticeSession?.missed||[];label="Retry missed practice questions"}
 else ids=all.map((_,id)=>id);
 ids=learnPriority(ids,s).slice(0,limit);
 if(!ids.length){learnLeave("topics");app.innerHTML=learnTop("PRACTICE","Nothing to practise in this set","There are no matching questions yet.")+'<button class="primary" onclick="learnStartPractice(\'mixed\')">Start mixed practice</button>';return}
 learnLeave("topics");learnPracticeSession={ids,label,pos:0,answer:null,options:shuffle(all[ids[0]].choices),correct:0,missed:[]};learnRenderPractice();
}
function learnRenderPractice(){
 const p=learnPracticeSession;if(!p)return learnTopicsPage();const id=p.ids[p.pos],q=all[id],marked=p.answer!==null;
 app.innerHTML='<div class="question-head"><div><div class="eyebrow">LEARNING PRACTICE / '+esc(p.label)+'</div><h2>Question '+(p.pos+1)+' of '+p.ids.length+'</h2></div><div class="row">'+learnBookmarkButton(id)+'<button class="quiet" onclick="learnTopicsPage()">Exit practice</button></div></div>'+learnBar(p.pos+(marked?1:0),p.ids.length)+'<div class="learn-practice-layout"><section class="panel question-panel learn-question"><div class="pill">'+esc(q.topic)+'</div><h2 class="question-text">'+esc(q.q)+'</h2>'+p.options.map((v,i)=>'<button class="choice learn-choice '+(marked?(v===q.answer?"is-right":v===p.answer?"is-wrong":""):"")+'" '+(marked?"disabled":"")+' onclick="learnChoose('+i+')"><span class="letter">'+String.fromCharCode(65+i)+'</span><span class="choice-text">'+esc(v)+'</span>'+(marked&&v===q.answer?'<span class="learn-choice-mark">Correct</span>':marked&&v===p.answer?'<span class="learn-choice-mark">Your answer</span>':'')+'</button>').join("")+(marked?'<div class="learn-feedback '+(p.answer===q.answer?"positive":"negative")+'"><h3>'+(p.answer===q.answer?"Correct. Well done.":"Not quite — learn the reason.")+'</h3><p class="learn-answer">'+esc(q.answer)+'</p><p>'+esc(q.explanation||q.answer)+'</p><small>Discover Canada · '+esc(q.chapter||q.topic)+'</small></div><div class="row spread actions"><small>Answer recorded in your learning progress.</small><button class="primary" onclick="learnNextPractice()">'+(p.pos===p.ids.length-1?"See practice results":"Next question")+'</button></div>':'<p class="learn-fine">Choose an answer to receive feedback immediately. Think through the question before checking.</p>')+'</section><aside class="panel learn-session-side"><div class="eyebrow">THIS SESSION</div><div class="learn-session-score">'+p.correct+'<span> correct</span></div><p class="muted">'+(p.pos+(marked?1:0))+'/'+p.ids.length+' answered</p>'+learnBar(p.pos+(marked?1:0),p.ids.length)+'<div class="learn-session-detail"><strong>'+p.missed.length+'</strong> missed so far</div><p class="learn-fine">No time limit. Each submitted answer updates your topic accuracy and mistake notebook. Mock exam scores are kept separately.</p></aside></div>';
}
function learnChoose(i){
 const p=learnPracticeSession;if(!p||p.answer!==null||!Number.isInteger(i)||i<0||i>=p.options.length)return;
 const id=p.ids[p.pos],answer=p.options[i],ok=answer===all[id].answer;p.answer=answer;if(ok)p.correct++;else p.missed.push(id);
 const prev=learning.practice[id]||{};learning.practice[id]={correct:ok,at:Date.now(),count:(Number(prev.count)||0)+1,correctCount:(Number(prev.correctCount)||0)+(ok?1:0)};
 learnActivity("questions",id);learnRenderPractice();
 document.querySelector?.(".learn-feedback")?.scrollIntoView({block:"nearest"});
}
function learnNextPractice(){
 const p=learnPracticeSession;if(!p||p.answer===null)return;
 if(p.pos+1===p.ids.length){learnPracticeResults();return}
 p.pos++;p.answer=null;p.options=shuffle(all[p.ids[p.pos]].choices);learnRenderPractice();window.scrollTo(0,0);
}
function learnPracticeResults(){
 const p=learnPracticeSession;if(!p)return learnTopicsPage();learnSetNav("topics");
 app.innerHTML=learnTop("LEARNING PRACTICE / SUMMARY","Practice complete",p.label)+
 '<section class="panel learn-finish"><div class="score '+(p.correct/p.ids.length>=.75?"good":"warn")+'">'+p.correct+'/'+p.ids.length+'</div><h2>'+learnPercent(p.correct,p.ids.length)+'% correct</h2><p class="muted">'+(p.missed.length?p.missed.length+" missed questions have been added to your mistake notebook.":"All answers in this session were correct.")+'</p>'+learnBar(p.correct,p.ids.length,p.missed.length?"amber":"")+'<div class="row actions">'+(p.missed.length?'<button class="primary" onclick="learnStartPractice(\'session\')">Retry missed questions</button>':'<button class="primary" onclick="learnStartPractice(\'mixed\')">Continue practice</button>')+'<button onclick="learnNotebook()">Open mistake notebook</button><button onclick="learnHub()">Learning dashboard</button></div></section>';
 window.scrollTo(0,0);
}
function learnFlashHub(){
 learnLeave("flash");const due=learnDue(),fresh=learnNewCards(),rated=Object.keys(learning.flash).map(Number).filter(learnValidId),later=rated.length-due.length;
 app.innerHTML=learnTop("RECALL / SPACED REPETITION","Flashcards","Try to recall each answer before revealing it. Your confidence rating determines when the card appears again.")+
 '<section class="learn-overview learn-three"><div class="learn-metric"><small>Due for review</small><strong>'+due.length+'</strong><small>Scheduled cards ready now</small></div><div class="learn-metric"><small>New cards</small><strong>'+fresh.length+'</strong><small>Not yet self-rated</small></div><div class="learn-metric"><small>Scheduled for later</small><strong>'+later+'</strong><small>Return when these cards are due</small></div></section>'+
 '<section class="learn-main-grid"><article class="panel learn-feature"><h2>Daily review</h2><p>Review up to 20 cards. Due cards come first, with new cards added if there is room. The answer remains hidden until you reveal it.</p><div class="row"><button class="primary" onclick="learnStartFlash(\'daily\')" '+(!due.length&&!fresh.length?"disabled":"")+'>Start daily review</button><button onclick="learnStartFlash(\'due\')" '+(!due.length?"disabled":"")+'>Due only</button></div></article><article class="panel learn-feature"><h2>Choose a topic</h2><p>Focus on one subject. This option can also revisit cards scheduled for later.</p><label class="mode-label">Topic <select id="flashTopic">'+learnTopics().map((name,i)=>'<option value="'+i+'">'+esc(name)+'</option>').join("")+'</select></label><button class="primary" onclick="learnStartFlash(\'topic\',Number(document.getElementById(\'flashTopic\').value))">Study topic cards</button></article></section><div class="panel learn-feature"><h3>How the review schedule works</h3><div class="learn-interval-grid"><div><strong>Again</strong><small>Return in 10 minutes</small></div><div><strong>Hard</strong><small>Return in 1 day</small></div><div><strong>Good</strong><small>Increasing intervals up to 30 days</small></div><div><strong>Easy</strong><small>Longer intervals up to 60 days</small></div></div><p class="learn-fine">This is a simple spaced-repetition scheduler. Ratings are your own assessment of recall; they are not proof that you answered a graded question correctly. A card can be reviewed sooner through topic practice.</p></div>';
}
function learnStartFlash(kind="daily",topic=0){
 const due=learnDue(),fresh=learnNewCards(),now=Date.now();let ids,label;
 if(kind==="due"){ids=due;label="Due review"}
 else if(kind==="topic"){const name=learnTopics()[topic];if(!name)return;const list=all.map((q,id)=>q.topic===name?id:-1).filter(learnValidId);ids=shuffle(list).sort((a,b)=>{const x=learning.flash[a],y=learning.flash[b];const rank=r=>r&&r.due<=now?0:!r?1:2;return rank(x)-rank(y)||(x?.due||0)-(y?.due||0)});label=name}
 else{ids=[...due,...shuffle(fresh)];label="Daily review"}
 ids=[...new Set(ids)].slice(0,20);
 if(!ids.length){learnLeave("flash");app.innerHTML=learnTop("FLASHCARDS","You're caught up","No cards match this review. You can choose a topic to revisit scheduled cards.")+'<button class="primary" onclick="learnFlashHub()">Back to flashcards</button>';return}
 learnLeave("flash");learnFlashSession={ids,label,pos:0,revealed:false,showOptions:false,options:shuffle(all[ids[0]].choices),counts:{again:0,hard:0,good:0,easy:0}};learnRenderFlash();
}
function learnFlashSchedule(id,rating){
 const level=Math.max(0,Math.min(5,Number(learning.flash[id]?.level)||0));
 if(rating==="again")return {level:0,ms:10*60000,label:"10 min"};
 if(rating==="hard")return {level:Math.max(0,level-1),ms:DAY,label:"1 day"};
 if(rating==="good"){const n=Math.min(5,level+1),days=[0,1,3,7,14,30][n];return {level:n,ms:days*DAY,label:days+" "+(days===1?"day":"days")}}
 if(rating==="easy"){const n=Math.min(5,level+2),days=[0,3,3,7,30,60][n];return {level:n,ms:days*DAY,label:days+" days"}}
 return null;
}
function learnRenderFlash(){
 const f=learnFlashSession;if(!f)return learnFlashHub();const id=f.ids[f.pos],q=all[id],reviewed=learning.flash[id];
 app.innerHTML='<div class="question-head"><div><div class="eyebrow">FLASHCARDS / '+esc(f.label)+'</div><h2>Card '+(f.pos+1)+' of '+f.ids.length+'</h2></div><div class="row">'+learnBookmarkButton(id)+'<button class="quiet" onclick="learnFlashHub()">Exit review</button></div></div>'+learnBar(f.pos,f.ids.length)+'<section class="panel learn-flash-card"><div class="row spread"><span class="pill">'+esc(q.topic)+'</span>'+learnBadge(reviewed?"Previously reviewed":"New card")+'</div><div class="learn-flash-prompt"><small>RECALL THE ANSWER</small><h2 class="question-text">'+esc(q.q)+'</h2><p class="muted">Say or think of your answer before revealing it.</p></div>'+(!f.revealed?'<div class="row learn-flash-controls"><button class="primary" onclick="learnRevealFlash()">Reveal answer</button><button onclick="learnFlashOptions()">'+(f.showOptions?"Hide choices":"Show choices if needed")+'</button></div>'+(f.showOptions?'<div class="learn-hint-options">'+f.options.map(v=>'<div>'+esc(v)+'</div>').join("")+'</div>':''):'<div class="learn-flash-answer"><div class="eyebrow">ANSWER</div><h3>'+esc(q.answer)+'</h3><p>'+esc(q.explanation||q.answer)+'</p><small>Discover Canada · '+esc(q.chapter||q.topic)+'</small></div><p class="muted">How well did you remember this answer?</p><div class="learn-rating-grid">'+[["again","Again"],["hard","Hard"],["good","Good"],["easy","Easy"]].map(([rating,title])=>'<button class="learn-rating '+rating+'" onclick="learnRateFlash(\''+rating+'\')"><strong>'+title+'</strong><small>'+learnFlashSchedule(id,rating).label+'</small></button>').join("")+'</div>')+'</section><p class="learn-fine">If you needed to see the choices, rate your recall conservatively. Your rating only schedules future review.</p>';
}
function learnRevealFlash(){if(!learnFlashSession)return;learnFlashSession.revealed=true;learnRenderFlash()}
function learnFlashOptions(){if(!learnFlashSession||learnFlashSession.revealed)return;learnFlashSession.showOptions=!learnFlashSession.showOptions;learnRenderFlash()}
function learnRateFlash(rating){
 const f=learnFlashSession;if(!f||!f.revealed)return;const id=f.ids[f.pos],schedule=learnFlashSchedule(id,rating);if(!schedule)return;
 const prev=learning.flash[id]||{};learning.flash[id]={level:schedule.level,due:Date.now()+schedule.ms,last:Date.now(),rating,reviews:(Number(prev.reviews)||0)+1};
 f.counts[rating]++;learnActivity("cards",id);f.pos++;f.revealed=false;f.showOptions=false;
 if(f.pos>=f.ids.length){learnFlashResults();return}f.options=shuffle(all[f.ids[f.pos]].choices);learnRenderFlash();window.scrollTo(0,0);
}
function learnFlashResults(){
 const f=learnFlashSession;if(!f)return learnFlashHub();learnSetNav("flash");
 app.innerHTML=learnTop("FLASHCARDS / SUMMARY","Review complete",f.ids.length+" cards reviewed and scheduled for your next review.")+
 '<section class="panel learn-finish"><div class="learn-interval-grid">'+Object.entries(f.counts).map(([k,n])=>'<div><strong>'+n+'</strong><small>'+esc(k[0].toUpperCase()+k.slice(1))+'</small></div>').join("")+'</div><p class="muted">Cards rated Again are due in 10 minutes. Other ratings schedule longer intervals. You can practise the topics independently at any time.</p><div class="row actions"><button class="primary" onclick="learnFlashHub()">Return to flashcards</button><button onclick="learnStartPractice(\'mixed\')">Test your recall with questions</button><button onclick="learnHub()">Learning dashboard</button></div></section>';
 window.scrollTo(0,0);
}
function learnNotebook(mode="mistakes"){
 learnLeave("notebook");learnNotebookMode=mode==="bookmarks"?"bookmarks":"mistakes";learnNotebookLimit=18;const s=learnSnapshot();
 app.innerHTML=learnTop("REVIEW / RETRIEVAL","Mistake notebook","Revisit anything missed on your latest graded attempt. Answer it correctly in practice or an exam to clear it from unresolved mistakes.")+
 '<div class="learn-notebook-toolbar"><div class="learn-tabs"><button class="'+(learnNotebookMode==="mistakes"?"nav-active":"")+'" onclick="learnNotebook(\'mistakes\')">Unresolved mistakes ('+s.misses.length+')</button><button class="'+(learnNotebookMode==="bookmarks"?"nav-active":"")+'" onclick="learnNotebook(\'bookmarks\')">Bookmarks ('+learnBookmarks().length+')</button></div><button class="primary" onclick="learnStartPractice(\''+learnNotebookMode+'\')">Practise this set</button></div><div class="learn-search-row"><label class="learn-input-wrap"><span>Search questions</span><input id="notebookSearch" type="search" placeholder="Search question, answer, explanation..." oninput="learnNotebookLimit=18;learnNotebookResults()"></label><label class="learn-input-wrap"><span>Topic</span><select id="notebookTopic" onchange="learnNotebookLimit=18;learnNotebookResults()"><option value="">All topics</option>'+learnTopics().map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join("")+'</select></label></div><div id="notebookResults"></div>';
 learnNotebookResults();
}
function learnNotebookResults(){
 const el=document.getElementById("notebookResults");if(!el)return;const s=learnSnapshot(),topic=document.getElementById("notebookTopic")?.value||"",query=(document.getElementById("notebookSearch")?.value||"").toLowerCase().trim();
 const ids=(learnNotebookMode==="bookmarks"?learnBookmarks():s.misses).filter(id=>(topic===""||all[id].topic===learnTopics()[Number(topic)])&&(!query||(all[id].q+" "+all[id].answer+" "+(all[id].explanation||"")).toLowerCase().includes(query))).sort((a,b)=>(s.latest.get(b)?.at||0)-(s.latest.get(a)?.at||0));
 el.innerHTML='<div class="learn-result-count">'+ids.length+' matching questions</div>'+(ids.length?'<div class="learn-note-list">'+ids.slice(0,learnNotebookLimit).map(id=>{const q=all[id],r=s.latest.get(id);return '<article class="learn-note-item"><div class="row spread"><small>'+esc(q.topic)+' · '+(r?(r.correct?"Latest answer correct":"Latest answer missed"):"Not assessed")+'</small>'+learnBookmarkButton(id)+'</div><h3>'+esc(q.q)+'</h3><details><summary>Reveal correct answer and explanation</summary><div class="learn-note-answer"><strong>'+esc(q.answer)+'</strong><p>'+esc(q.explanation||q.answer)+'</p><small>Discover Canada · '+esc(q.chapter||q.topic)+'</small></div></details></article>'}).join("")+'</div>':'<div class="panel learn-empty"><h2>'+ (query||topic!==""?"No matching questions":learnNotebookMode==="mistakes"?"No unresolved mistakes yet":"No bookmarks yet")+'</h2><p class="muted">'+(query||topic!==""?"Try another search or topic.":"Complete an exam or learning practice, and bookmark questions you want to revisit.")+'</p><button class="primary" onclick="learnStartPractice(\'mixed\')">Start mixed practice</button></div>')+(ids.length>learnNotebookLimit?'<button class="learn-more" onclick="learnNotebookLimit+=18;learnNotebookResults()">Show more questions ('+Math.min(learnNotebookLimit,ids.length)+' of '+ids.length+')</button>':'');
}
function learnLibrary(){
 learnLeave("library");learnNotesLimit=18;const count=guides.reduce((n,x)=>n+x.length,0);
 app.innerHTML=learnTop("UNDERSTAND / STUDY LIBRARY","Search the study material","Explore all "+count+" study sections without having to remember which mock exam contains a topic.")+'<div class="learn-search-row"><label class="learn-input-wrap"><span>Search all study notes</span><input id="studySearch" type="search" placeholder="e.g. Confederation, Charter, Quebec, 1982..." oninput="learnNotesLimit=18;learnLibraryResults()"></label><label class="learn-input-wrap"><span>Subject</span><select id="libraryTopic" onchange="learnNotesLimit=18;learnLibraryResults()"><option value="">All subjects</option>'+learnTopics().map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join("")+'</select></label><label class="learn-input-wrap"><span>Reading status</span><select id="libraryStatus" onchange="learnNotesLimit=18;learnLibraryResults()"><option value="">All sections</option><option value="new">Not reviewed</option><option value="read">Reviewed</option></select></label></div><div id="libraryResults"></div>';
 learnLibraryResults();
}
function learnLibraryResults(){
 const el=document.getElementById("libraryResults");if(!el)return;
 const q=(document.getElementById("studySearch")?.value||"").toLowerCase().trim().split(/\s+/).filter(Boolean),topic=document.getElementById("libraryTopic")?.value||"",status=document.getElementById("libraryStatus")?.value||"";
 const notes=guides.flatMap((items,t)=>items.map((section,g)=>({...section,t,g,read:!!studyProgress[t+":"+g]}))).filter(n=>(topic===""||n.topic===learnTopics()[Number(topic)])&&(!status||(status==="read")===n.read)&&q.every(word=>(n.title+" "+n.topic+" "+n.body).toLowerCase().includes(word)));
 el.innerHTML='<div class="learn-result-count">'+notes.length+' matching study sections</div>'+(notes.length?'<div class="learn-library-grid">'+notes.slice(0,learnNotesLimit).map(n=>'<article class="learn-note-item"><div class="row spread"><small>Guide '+(n.t+1)+' · '+esc(n.topic)+'</small>'+learnBadge(n.read?"Reviewed":"Not reviewed",n.read?"positive":"")+'</div><h3>'+esc(n.title)+'</h3><p>'+esc(n.body)+'</p><div class="row"><button onclick="learnOpenSection('+n.t+','+n.g+')">Open study section</button><button class="study-button" onclick="learnStartPractice(\'guide\','+n.t+','+n.g+')">Related practice</button></div></article>').join("")+'</div>':'<div class="panel learn-empty"><h2>No matching notes</h2><p class="muted">Try a shorter keyword or remove the subject or reading-status filter.</p></div>')+(notes.length>learnNotesLimit?'<button class="learn-more" onclick="learnNotesLimit+=18;learnLibraryResults()">Show more sections ('+Math.min(learnNotesLimit,notes.length)+' of '+notes.length+')</button>':'');
}
function learnOpenSection(t,g){openStudy(t);jumpStudy(g)}
