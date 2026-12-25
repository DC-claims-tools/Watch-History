import {F,db,pulse,doc,col,get,source,pathFor,$,escape as esc,fmt,left,labels,auth,action,icon,brand,random,notify,message} from './common.js';

// Each list button reads its own record. Editors read the current draft.
export function addNoteCopy(header,body,read=()=>body.value,group=null){
 const button=document.createElement('button'),feedback=document.createElement('small');
 button.type='button';
 button.className='primary';
 button.style.cssText='display:inline-flex;align-items:center;gap:7px;flex:none;white-space:nowrap';
 button.setAttribute('aria-live','polite');
 feedback.setAttribute('role','status');
 feedback.hidden=true;
 let timeout;
 function reset(){
  clearTimeout(timeout);
  button.innerHTML=icon('copy',16)+(group?' Copy all':' Copy');
  button.disabled=group?!group.ready:!read().length;
  feedback.hidden=true;
  feedback.replaceChildren();
 }
 button.onclick=async()=>{
  let text;
  try{text=read()}catch{
   reset();
   feedback.textContent='This note is too large to copy in one go. Copy the parts individually.';
   feedback.hidden=false;
   return;
  }
  if(!text)return;
  clearTimeout(timeout);
  try{
   await navigator.clipboard.writeText(text);
   if(!button.isConnected||(!group&&read()!==text))return;
   feedback.hidden=true;
   feedback.replaceChildren();
   button.innerHTML=icon('check',16)+' Copied';
   timeout=setTimeout(()=>{if(button.isConnected)reset()},1800);
  }catch{
   if(!button.isConnected||(!group&&read()!==text))return;
   reset();
   // Use a native selection so a trailing line break is retained on manual copy.
   feedback.textContent='Automatic copy unavailable. The note is selected for manual copying.';
   feedback.hidden=false;
   let field=body;
   if(!(body instanceof HTMLTextAreaElement)){
    field=document.createElement('textarea');
    field.readOnly=true;
    field.rows=body?9:3;
    field.setAttribute('aria-label','Note text');
    field.value=text;
    if(body)body.replaceChildren(field);
    else feedback.append(field);
   }
   field.focus();field.select();
  }
 };
 header.append(button);
 header.after(feedback);
 body?.addEventListener('input',reset);
 reset();
 return button;
}

// Group the complete snapshot before applying search. A title is not a batch ID.
function splitNotes(records){
 const groups=new Map();
 for(const note of records){
  const b=note.noteBatch;
  if(note.type!=='note'||typeof b?.id!=='string'||!/^note-batch-[a-zA-Z0-9_-]+$/.test(b.id))continue;
  if(!groups.has(b.id))groups.set(b.id,{info:b,parts:[]});
  groups.get(b.id).parts.push(note);
 }
 for(const [id,g] of groups){
  const {total,name,filename,originalLength}=g.info;
  if(!Number.isSafeInteger(total)||total<2||total>10000){groups.delete(id);continue}
  const indexes=new Set();
  let conflict=typeof name!=='string'||!name.trim()||name.length>160||
    typeof filename!=='string'||!filename||filename.length>200||
    !Number.isSafeInteger(originalLength)||originalLength<1||originalLength>total*100000;
  let nonempty=false;
  for(const note of g.parts){
   const b=note.noteBatch;
   if(b.total!==total||b.name!==name||b.filename!==filename||b.originalLength!==originalLength||
      !Number.isSafeInteger(b.index)||b.index<1||b.index>total||indexes.has(b.index)||
      typeof note.text!=='string'||note.text.length>100000)conflict=true;
   indexes.add(b.index);
   if(note.text?.length)nonempty=true;
  }
  if(!conflict)g.parts.sort((a,b)=>a.noteBatch.index-b.noteBatch.index);
  g.problem=conflict?'Conflicting parts':indexes.size!==total?'Missing parts':!nonempty?'Empty note':'';
  g.ready=!g.problem;
 }
 return groups;
}

function showSplitNotes(container,shown,groups){
 if(!groups.size||!shown.length)return;
 const cards=new Map(shown.map((note,i)=>[note,container.children[i]])),rendered=new Set();
 for(const note of shown){
  const group=groups.get(note.noteBatch?.id);
  if(!group||rendered.has(group))continue;
  rendered.add(group);
  const {info,parts,problem}=group,visible=parts.filter(part=>cards.has(part));
  const section=document.createElement('section');
  section.className='card stack note-batch';
  const count=problem?parts.length+' of '+info.total+' parts · '+problem:
    info.total+' parts'+(visible.length<info.total?' · '+visible.length+' shown':'');
  const title=typeof info.name==='string'&&info.name.trim()?info.name:'Split note';
  section.innerHTML='<div class="wide noWrap"><div class="grow"><h3>'+esc(title)+'</h3><small'+(problem?' class="amber"':'')+'>'+esc(count)+'</small></div></div><div class="guestgrid"></div>';
  // Join lazily, using the saved part numbers and no extra separators.
  addNoteCopy(section.firstElementChild,null,()=>parts.map(part=>part.text).join(''),group);
  cards.get(note).before(section);
  const grid=section.lastElementChild;
  for(const part of visible)grid.append(cards.get(part));
 }
}

// Every new grant replaces the complete view, including an open editor.
let generation=0;
export async function viewer(p,leave,lose){
 const gen=++generation,valid=()=>gen===generation&&$('guest');
 const has=k=>p.scopes.includes(k),types=['tv','movie','note'].filter(has),picks=has('picks');
 let records=[],groups=new Map(),filter='',mode=picks?'picks':types[0],busy=false,dirty=false;
 const root=$('guest');root.className='wrap stack big';
 root.innerHTML=`<header class="wide noWrap">${brand(p.kind==='pair'?'Paired browser':picks?'Selected titles':'Shared library')}<div class="row"><span class="timer mint" id="remaining">${left(p.end)}</span><button id="leave" class="headerbtn" aria-label="Lock this browser">${icon('lock',17)}<span class="optional">Lock</span></button></div></header>
 <div class="wide"><h1>${picks?'Shared picks':'Watch History'}</h1><div class="actions">
 ${p.kind==='public'?'<button id="pair">Pair browser</button><button id="owner">Owner</button>':''}
 <button id="refresh" aria-label="Refresh">${icon('refresh',18)}</button></div></div>
 <div class="chips">${types.concat(has('history')?['history']:[]).map(k=>`<button data-view="${k}">${labels[k]}</button>`).join('')}</div>
 <div class="wide"><input class="grow" id="search" placeholder="Search shared titles" aria-label="Search shared items" type="search"><button id="add" class="primary" hidden>${icon('plus',17)} Add</button></div>
 <p id="count" class="sub" role="status">Loading…</p><div class="guestgrid" id="items"></div>
 <div class="wide"><small>Stored in memory for this session</small>
 ${has('transfer')?'<div class="actions"><button id="export">Export JSON</button>'+(has('edit')?'<button id="import">Import JSON</button><input id="file" type="file" accept=".json,application/json" hidden>':'')+'</div>':''}</div><dialog id="editPanel"></dialog>`;
 $('leave').onclick=leave;
 if($('pair'))$('pair').onclick=()=>location.replace('?pair=1');
 if($('owner'))$('owner').onclick=()=>location.replace('?locked=owner');
 for(const b of root.querySelectorAll('[data-view]'))b.onclick=()=>{mode=b.dataset.view;$('search').value=filter='';paint()};
 $('search').oninput=e=>{filter=e.target.value.toLowerCase().trim();paint()};
 $('refresh').onclick=action(load);$('add').onclick=()=>edit();
 const drawer=$('editPanel');
 drawer.onclick=e=>{if(e.target===drawer&&!dirty)drawer.close()};
 drawer.onclose=()=>{drawer.replaceChildren();dirty=false};
 function draw(inner){
  drawer.innerHTML=`<div class="stack">${inner}<button id="closeDlg">Close</button><div id="editError" role="alert"></div></div>`;
  $('closeDlg').onclick=()=>drawer.close();if(!drawer.open)drawer.showModal();
 }
 function safe(fn){
  return action(async()=>{try{await fn()}catch(e){
   if(e.code==='permission-denied')return lose();
   if(valid()&&drawer.open)$('editError').innerText=message(e);else throw e;
  }});
 }
 async function load(){
  if(busy||!valid())return;
  busy=true;
  try{
   let rows=[];
   if(picks){
    const s=await get('whPicks/'+p.token);rows=s.data().items;
   }else for(const type of types){
    if(type==='note'){
     const snap=await F.getDocsFromServer(F.query(col(source),F.where('item.type','==','note')));
     for(const d of snap.docs){
      const i=d.data().item;
      if(!i.trashedAt&&typeof i.text==='string')rows.push({id:d.id,type,title:i.title,text:i.text,updatedAt:i.updatedAt,noteBatch:i.noteBatch});
     }
    }else{
     const shelf='whShelf/'+type+'/';
     const snap=await F.getDocsFromServer(col(shelf+'cards'));
     const progress=has('history')?new Map((await F.getDocsFromServer(col(shelf+'progress'))).docs.map(d=>[d.id,d.data().entries])):new Map();
     for(const d of snap.docs)rows.push({id:d.id,type,title:d.data().title,year:d.data().year,entries:progress.get(d.id)||[]});
    }
   }
   if(!valid())return;
   groups=splitNotes(rows);
   records=rows.sort((a,b)=>a.title.localeCompare(b.title));paint();
  }finally{busy=false}
 }
 function paint(){
  if(!valid())return;
  const hist=mode==='history',notes=mode==='note';
  for(const b of root.querySelectorAll('[data-view]'))b.classList.toggle('active',b.dataset.view===mode);
  $('add').hidden=!has('edit')||hist||picks;$('search').placeholder=notes?'Search notes':'Search shared titles';
  const rows=records.filter(i=>(picks||hist||i.type===mode)&&i.title.toLowerCase().includes(filter));
  const shown=hist?rows.flatMap(i=>(i.entries||[]).map(e=>({...i,date:e.at||e,ep:e.at?'S'+e.s+' · E'+e.e:''}))).sort((a,b)=>String(b.date).localeCompare(String(a.date))):rows;
  $('count').textContent=shown.length+' '+(hist?'viewing':notes?'note':'title')+(shown.length===1?'':'s');
  $('items').innerHTML=shown.map((i,n)=>`<article class="entry"><small class="eyebrow">${i.type==='tv'?'TV show':i.type==='movie'?'Movie':'Note'} ${esc(i.year)}</small><h3>${esc(i.title)}</h3>
  ${hist?'<p>'+esc(i.ep)+' '+esc(fmt(Date.parse(i.date)))+'</p>':has('history')&&!notes?'<p>'+(!i.entries.length?'Not watched':i.type==='movie'?'Watched '+esc(fmt(Date.parse(i.entries[0]))):i.entries.length+' episodes watched')+'</p>':''}
  ${hist||picks?'':`<div class="actions">${notes?`<button id="read${n}">Open</button>`:''}${has('edit')?`<button id="update${n}">Edit</button>`:''}
  ${i.type==='movie'&&has('edit')&&has('history')?`<button id="watched${n}">${i.entries.length?'Undo watched':'Mark watched'}</button>`:''}
  ${has('delete')?`<button id="remove${n}" class="danger">Delete</button>`:''}</div>`}</article>`).join('')||'<p class="notice">Nothing to show here.</p>';
  shown.forEach((r,i)=>{
   const open=$('read'+i);
   if(open){
    const actions=open.parentElement;
    open.after(addNoteCopy(actions,null,()=>r.text));
    actions.style.display='grid';
    actions.style.gridTemplateColumns='repeat(2,minmax(0,1fr))';
    if(actions.childElementCount===3)actions.lastElementChild.style.gridColumn='1 / -1';
    open.onclick=()=>{
     draw('<div class="wide noWrap" id="noteHeader"><h2 class="grow" style="overflow-wrap:anywhere">'+esc(r.title)+'</h2></div><div id="noteBody" tabindex="0" class="text" style="max-height:52svh;overflow:auto;user-select:text"></div>');
     $('noteBody').textContent=r.text;
     addNoteCopy($('noteHeader'),$('noteBody'),()=>r.text);
    };
   }
   if($('update'+i))$('update'+i).onclick=()=>edit(r);
   if($('remove'+i))$('remove'+i).onclick=()=>remove(r);
   if($('watched'+i))$('watched'+i).onclick=safe(()=>seen(r));
  });
  if(notes)showSplitNotes($('items'),shown,groups);
 }
 function writeNew(batch,row){
  const {type}=row;
  if(!types.includes(type)||typeof row.title!=='string'||!row.title.trim()||row.title.length>200)throw Error('Each entry needs a valid title and an allowed type.');
  const id=(type==='note'?'note-':'manual-')+random(),at=new Date().toISOString();
  let item={id,type,title:row.title.trim(),addedAt:at,updatedAt:at};
  if(type==='note'){
   if(typeof row.text!=='string'||row.text.length>100000)throw Error('Check the note text and length.');
   item.text=row.text;
  }else{
   const year=String(row.year||'');if(year&&!/^\d{4}$/.test(year))throw Error('Use a four-digit year.');
   Object.assign(item,{year,seasons:{},source:'manual',status:'watchlist',notes:'',aliases:[],rating:''});
   batch.set(doc(pathFor(type,'cards',id)),{title:item.title,year});
  }
  batch.set(doc(source+'/'+id),{item,deletedAt:null});
 }
 const conflict=()=>{throw Error('This item has changed. Close and refresh before editing.')};
 async function check(tx,r){
  const note=r.type==='note',ref=doc(source+'/'+r.id),card=note?ref:doc(pathFor(r.type,'cards',r.id));
  const d=(await tx.get(card)).data(),i=note?d?.item:d;
  if(!i||r.title!==i.title||(note?r.updatedAt!==i.updatedAt:r.year!==i.year))conflict();
  return {ref,card};
 }
 function edit(r){
  const note=mode==='note';
  draw(`<div class="wide noWrap" id="editHeader"><h2>${r?'Edit':'Add'} ${note?'note':mode==='tv'?'TV show':'movie'}</h2></div><label class="caption">Title<input id="title" maxlength="200"></label>${note?'<label class="caption">Text<textarea rows="9" id="body" maxlength="100000"></textarea></label>':'<label class="caption">Year<input id="year" inputmode="numeric" maxlength="4"></label>'}<button class="primary" id="submit">Save</button>`);
  $('title').value=r?.title||'';$(note?'body':'year').value=note?r?.text||'':r?.year||'';
  if(note)addNoteCopy($('editHeader'),$('body'));
  drawer.oninput=()=>dirty=true;
  $('submit').onclick=safe(async()=>{
   const title=$('title').value.trim(),text=$('body')?.value||'',year=$('year')?.value.trim()||'';
   if(!title||(year&&!/^\d{4}$/.test(year)))throw Error('Enter a title and check the year.');
   if(!r){const b=F.writeBatch(db);writeNew(b,{type:mode,title,text,year});pulse(b);await b.commit()}
   else await F.runTransaction(db,async tx=>{
    const {ref,card}=await check(tx,r);
    tx.update(ref,{'item.title':title,'item.updatedAt':new Date().toISOString(),...(note?{'item.text':text,'item.textLength':text.length}:{'item.year':year})});
    if(!note)tx.set(card,{title,year});pulse(tx);
   });
   if(!valid())return;drawer.close();await load();notify('Saved');
  });
 }
 function remove(r){
  draw(`<h2>Delete this item?</h2><p>${esc(r.title)} will be removed from the owner’s library.</p><button id="deleteItem" class="danger">Delete permanently</button>`);
  $('deleteItem').onclick=safe(async()=>{
   await F.runTransaction(db,async tx=>{
    const {ref,card}=await check(tx,r);
    pulse(tx);tx.delete(ref);if(r.type!=='note'){tx.delete(card);tx.delete(doc(pathFor(r.type,'progress',r.id)))}
   });
   if(!valid())return;drawer.close();await load();notify('Deleted');
  });
 }
 async function seen(r){
  const at=new Date().toISOString(),clear=!!r.entries.length;
  await F.runTransaction(db,async tx=>{
   const {ref}=await check(tx,r),prog=doc(pathFor('movie','progress',r.id));
   if(JSON.stringify((await tx.get(prog)).data()?.entries||[])!==JSON.stringify(r.entries))conflict();
   tx.update(ref,{'item.movieWatched':clear?null:{at},'item.updatedAt':at});
   pulse(tx);if(clear)tx.delete(prog);else tx.set(prog,{entries:[at]});
  });
  await load();
 }
 if($('export'))$('export').onclick=()=>{
  const file=new Blob([JSON.stringify(records.map(({id,updatedAt,noteBatch,...x})=>x),null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='Watch-History-shared.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 if($('import')){
  $('import').onclick=()=>$('file').click();
  $('file').onchange=action(async()=>{
   const file=$('file').files[0];if(!file)return;$('file').value='';
   if(file.size>1000000)throw Error('Choose a JSON file smaller than 1 MB.');
   const rows=JSON.parse(await file.text());
   if(!Array.isArray(rows)||!rows.length||rows.length>8)throw Error('Use a JSON list of up to 8 shared titles or notes.');
   const b=F.writeBatch(db);rows.forEach(x=>writeNew(b,x));pulse(b);
   draw(`<h2>Add ${rows.length} items?</h2><p>Imports titles, years, and note text as new records. Viewing dates are excluded.</p><button class="primary" id="importOk">Import</button>`);
   $('importOk').onclick=safe(async()=>{await b.commit();if(!valid())return;drawer.close();await load();notify('Imported')});
  });
 }
 await load();
}
