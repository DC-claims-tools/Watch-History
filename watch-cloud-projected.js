/* Firestore REST access: projected note lists, uncached body reads and atomic writes. */
(function(root){
'use strict';
const NOTE_FIELDS=['id','type','title','categoryId','color','addedAt','updatedAt','pinned','archived','trashedAt','noteBatch','textLength'];
const NOTE_MASK=NOTE_FIELDS.map(k=>'item.'+k).concat('deletedAt');
const BODY_MASK=['item.id','item.type','item.updatedAt','item.trashedAt','item.text','deletedAt'];
const stamp=r=>r?.deletedAt||r?.item?.updatedAt||'';
function noteMeta(item){
 if(item?.type!=='note')return item;
 const meta=Object.fromEntries(NOTE_FIELDS.filter(k=>Object.prototype.hasOwnProperty.call(item,k)).map(k=>[k,item[k]]));
 if(typeof item.text==='string')meta.textLength=item.text.length;
 return meta;
}
function changes(before,after){
 const ids=new Set([...Object.keys(before.items),...Object.keys(before.deleted),...Object.keys(after.items),...Object.keys(after.deleted)]),out=[];
 for(const id of ids){
  if(before.items[id]===after.items[id]&&before.deleted[id]===after.deleted[id])continue;
  let item=after.items[id]||null;
  if(item){item={...item};if(item.type==='note'){delete item.revisions;if(typeof item.text==='string')item.textLength=item.text.length}delete item.recentSeedPending}
  out.push({id,item});
 }
 return out;
}
function dataset(rows,previous,valid){
 const data={items:Object.create(null),deleted:Object.create(null)};
 for(const [id,r] of rows){
  if(r?.deletedAt){data.deleted[id]=r.deletedAt;continue}
  if(!r?.item)continue;
  const item=noteMeta(r.item);
  if(!valid(item.type==='note'?{...item,text:''}:item,id))continue;
  const old=previous.items[id];
  data.items[id]=old&&old.updatedAt===item.updatedAt&&JSON.stringify(old)===JSON.stringify(item)?old:item;
 }
 return data;
}
function encode(v){
 if(v===null)return {nullValue:null};
 if(typeof v==='string')return {stringValue:v};
 if(typeof v==='boolean')return {booleanValue:v};
 if(typeof v==='number'&&Number.isFinite(v))return Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v};
 if(Array.isArray(v))return {arrayValue:{values:v.map(x=>encode(x??null))}};
 if(v&&typeof v==='object')return {mapValue:{fields:encodeFields(v)}};
 throw Error('Unsupported Firebase value');
}
function encodeFields(v){return Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>[k,encode(x)]))}
function decode(v){
 if(!v||'nullValue'in v)return null;
 if('stringValue'in v)return v.stringValue;
 if('booleanValue'in v)return v.booleanValue;
 if('integerValue'in v)return Number(v.integerValue);
 if('doubleValue'in v)return Number(v.doubleValue);
 if('timestampValue'in v)return v.timestampValue;
 if('arrayValue'in v)return (v.arrayValue.values||[]).map(decode);
 if('mapValue'in v)return decodeFields(v.mapValue.fields||{});
 if('bytesValue'in v)return v.bytesValue;
 if('referenceValue'in v)return v.referenceValue;
 if('geoPointValue'in v)return v.geoPointValue;
 throw Error('Unexpected Firebase value');
}
function decodeFields(v){return Object.fromEntries(Object.entries(v||{}).map(([k,x])=>[k,decode(x)]))}
function row(d){return {...decodeFields(d.fields),_updateTime:d.updateTime}}
function client(config,getToken,signal,fetcher=root.fetch.bind(root)){
 const prefix='projects/'+config.projectId+'/databases/(default)/documents',endpoint='https://firestore.googleapis.com/v1/'+prefix,collection='publicWatchHistory';
 const name=id=>prefix+'/'+collection+'/'+id;
 async function request(path,body,params={},requestSignal){
  if(signal?.aborted||requestSignal?.aborted)throw Error('Session ended');
  const query=[['key',config.apiKey]];
  for(const [k,vs] of Object.entries(params))for(const v of Array.isArray(vs)?vs:[vs])query.push([k,v]);
  const url=endpoint+path+'?'+query.map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
  const token=await getToken(),headers={Accept:'application/json'};
  if(signal?.aborted||requestSignal?.aborted)throw Error('Session ended');
  if(token)headers.Authorization='Bearer '+token;
  if(body!==undefined)headers['Content-Type']='application/json';
  // A note request can be cancelled separately from the entire page session.
  const combined=requestSignal&&signal&&typeof AbortSignal!=='undefined'&&typeof AbortSignal.any==='function'?AbortSignal.any([signal,requestSignal]):requestSignal||signal;
  const response=await fetcher(url,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',signal:combined});
  const result=await response.json();
  if(signal?.aborted||requestSignal?.aborted)throw Error('Request cancelled');
  if(!response.ok){const e=Error(result?.error?.message||'Firebase request failed');e.code=response.status===403?'permission-denied':response.status===404?'not-found':response.status===409||response.status===412?'conflict':result?.error?.status||String(response.status);throw e}
  return result;
 }
 async function query(where,fields,readTime){
  const structuredQuery={from:[{collectionId:collection}],where};
  if(fields)structuredQuery.select={fields:fields.map(fieldPath=>({fieldPath}))};
  const body={structuredQuery};if(readTime)body.readTime=readTime;
  const result=await request(':runQuery',body);
  if(!Array.isArray(result))throw Error('Unexpected Firebase query response');
  return {documents:result.filter(x=>x.document).map(x=>x.document),readTime:result.at(-1)?.readTime||result.find(x=>x.readTime)?.readTime};
 }
 function typeFilter(op,value){return {fieldFilter:{field:{fieldPath:'item.type'},op,value}}}
 async function list(){
  // No note text or revisions are returned by any of these queries.
  const notes=await query(typeFilter('EQUAL',{stringValue:'note'}),NOTE_MASK);
  const paired=root.watchAccess?.kind==='full';
  const [other,deleted]=paired?[
   await query(typeFilter('IN',{arrayValue:{values:['movie','tv','note-category','collection'].map(stringValue=>({stringValue}))}}),null,notes.readTime),
   {documents:[]}
  ]:await Promise.all([
   query(typeFilter('NOT_EQUAL',{stringValue:'note'}),null,notes.readTime),
   query({unaryFilter:{field:{fieldPath:'deletedAt'},op:'IS_NOT_NULL'}},['deletedAt'],notes.readTime)
  ]);
  const rows=new Map();
  for(const d of [...notes.documents,...other.documents,...deleted.documents]){
   const id=d.name.split('/').at(-1),r=row(d);
   if(r.item?.type==='note')r.item=noteMeta(r.item);
   rows.set(id,r);
  }
  return rows;
 }
 async function body(meta,expected,requestSignal){
  if(!meta||meta.type!=='note'||meta.trashedAt||!expected?._updateTime||meta.updatedAt!==expected.item?.updatedAt)throw Error('Note changed. Refresh the library.');
  if(requestSignal?.aborted)throw Error('Note closed');
  const d=await request('/'+collection+'/'+encodeURIComponent(meta.id),undefined,{'mask.fieldPaths':BODY_MASK},requestSignal);
  const r=row(d),item=r.item;
  if(requestSignal?.aborted||signal?.aborted)throw Error('Note closed');
  if(r._updateTime!==expected._updateTime||r.deletedAt||item?.id!==meta.id||item.type!=='note'||item.trashedAt||typeof item.text!=='string'||item.text.length>100000)throw Error('This note changed or was deleted. Refresh and try again.');
  return item.text;
 }
 async function commit(expected,edits){
  if(!edits.length)return {writes:[],fallback:false};
  if(edits.length>400||new TextEncoder().encode(JSON.stringify(edits)).length>5*1024*1024)throw Error('Split this operation into smaller groups (maximum 400 records and 5 MiB).');
  async function attempt(scrub){
   const rows=[],writes=edits.map(c=>{
    const old=expected.get(c.id),currentDocument=old?{updateTime:old._updateTime}:{exists:false};
    if(old&&!old._updateTime)throw Error('Refresh the library before saving.');
    if(!c.item&&!scrub){rows.push({id:c.id,record:null});return {delete:name(c.id),currentDocument}}
    const item=c.item?{...c.item}:null;if(item?.type==='note'){delete item.revisions;if(typeof item.text==='string')item.textLength=item.text.length}
    const record=item?{item,deletedAt:null}:{item:null,deletedAt:new Date(Math.max(Date.now(),(Date.parse(stamp(old))||0)+1)).toISOString()};
    const write={update:{name:name(c.id),fields:encodeFields(record)},currentDocument};
    if(item?.type==='note'&&typeof item.text!=='string'){
     if(old?.item?.type!=='note')throw Error('New notes must include their contents.');
     write.updateMask={fieldPaths:NOTE_MASK.concat('item.revisions')};
    }
    rows.push({id:c.id,record:{...record,item:noteMeta(record.item)}});return write;
   });
   const extra=root.watchAccess?edits.flatMap(c=>root.watchAccess.mirrors(prefix,expected.get(c.id)?.item,c.item,c.id,encodeFields)):[];
   if(root.watchAccess)extra.push({update:{name:prefix+'/whPulse/latest',fields:encodeFields({writer:root.watchAccess.writer})},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]});
   const result=await request(':commit',{writes:writes.concat(extra)});
   if(result.writeResults?.length!==writes.length+extra.length)throw Error('Firebase save not confirmed. Refresh before retrying.');
   rows.forEach((x,i)=>{if(x.record)x.record._updateTime=result.writeResults[i].updateTime||result.commitTime});
   return {writes:rows,fallback:scrub};
  }
  try{return await attempt(false)}catch(e){
   if(e.code!=='permission-denied'||!edits.some(c=>!c.item&&expected.get(c.id)?.item))throw e;
   return attempt(true);
  }
 }
 return {list,body,commit};
}
root.WatchCloud={stamp,noteMeta,changes,dataset,client,encodeFields,decodeFields,NOTE_MASK,BODY_MASK};
})(globalThis);
