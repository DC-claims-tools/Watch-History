/* Cloud-only data transactions. Never writes browser storage. */
(function(root){
'use strict';
const stamp=r=>r?.deletedAt||r?.item?.updatedAt||'';
function same(a,b){return (!a&&!b)||!!a&&!!b&&!!a.item===!!b.item&&stamp(a)===stamp(b)}
function changes(before,after){
 const ids=new Set([...Object.keys(before.items),...Object.keys(before.deleted),...Object.keys(after.items),...Object.keys(after.deleted)]);
 const out=[];
 for(const id of ids){
  if(before.items[id]===after.items[id]&&before.deleted[id]===after.deleted[id])continue;
  let item=after.items[id]||null;
  if(item){item={...item};if(item.type==='note')delete item.revisions;delete item.recentSeedPending}
  out.push({id,item});
 }
 return out;
}
function dataset(rows,previous,valid){
 const data={items:Object.create(null),deleted:Object.create(null)};
 for(const [id,r] of rows){
  if(r?.deletedAt){data.deleted[id]=r.deletedAt;continue}
  if(!r?.item||!valid(r.item,id))continue;
  const old=previous.items[id];
  data.items[id]=old&&old.updatedAt===r.item.updatedAt?old:r.item;
 }
 return data;
}
async function commit(fs,f,collection,expected,edits){
 if(!edits.length)return {writes:[],fallback:false};
 if(edits.length>400||new TextEncoder().encode(JSON.stringify(edits)).length>5*1024*1024)throw Error('This operation is too large for one cloud transaction. Split it into smaller imports (maximum 400 records and 5 MiB per operation).');
 const refs=edits.map(c=>fs.doc(f,collection,c.id));
 async function attempt(scrub){
  const writes=edits.map(c=>({id:c.id,record:c.item?{item:JSON.parse(JSON.stringify(c.item)),deletedAt:null}:scrub?{item:null,deletedAt:new Date(Math.max(Date.now(),(Date.parse(stamp(expected.get(c.id)))||0)+1)).toISOString()}:null}));
  await fs.runTransaction(f,async tx=>{
   const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
   for(let i=0;i<refs.length;i++){
    if(!same(snaps[i].exists()?snaps[i].data():null,expected.get(edits[i].id)||null))throw Error('A record changed on another device. Refresh and try again.');
   }
   for(let i=0;i<refs.length;i++){const r=writes[i].record;if(r===null)tx.delete(refs[i]);else tx.set(refs[i],r)}
  });
  return {writes,fallback:scrub};
 }
 try{return await attempt(false)}catch(e){
  // Legacy rules forbid document deletion: erase the content, retain an empty marker.
  if(e?.code!=='permission-denied'||!edits.some(c=>!c.item&&expected.get(c.id)?.item))throw e;
  return attempt(true);
 }
}
root.WatchCloud={stamp,same,changes,dataset,commit};
})(globalThis);
