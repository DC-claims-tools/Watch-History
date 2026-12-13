/* Watch History local storage. IndexedDB transactions are the durable source of truth.
   Records and deletion tombstones are stored independently; a batch commits atomically.
   Legacy localStorage is removed by the caller only after initialization commits. */
(function(root){
"use strict";
const NAME="watch-history-indexed-v1", VERSION=1;
function readRequest(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error("IndexedDB request failed"))})}
function txDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error("IndexedDB transaction aborted"));tx.onerror=()=>{} }) }
function openConnection(){
 return new Promise((resolve,reject)=>{
  if(!root.indexedDB)return reject(Error("IndexedDB is unavailable in this browser"));
  let req,settled=false;
  try{req=root.indexedDB.open(NAME,VERSION)}catch(e){reject(e);return}
  req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains("records"))d.createObjectStore("records",{keyPath:"id"});if(!d.objectStoreNames.contains("meta"))d.createObjectStore("meta");if(!d.objectStoreNames.contains("snapshots"))d.createObjectStore("snapshots")};
  req.onblocked=()=>{settled=true;reject(Error("Close other Watch History tabs, then reload to enable the new database."))};
  req.onerror=()=>{settled=true;reject(req.error||Error("Cannot open IndexedDB"))};
  req.onsuccess=()=>{if(settled){req.result.close();return}settled=true;const d=req.result;d.onversionchange=()=>d.close();resolve(d)};
 })
}
function recordFrom(data,id){
 return data.items[id]?{id,item:data.items[id],deletedAt:null}:data.deleted[id]?{id,item:null,deletedAt:data.deleted[id]}:null;
}
function recordTime(row){return row?.deletedAt||row?.item?.updatedAt||""}
function dataset(rows){
 const data={items:Object.create(null),deleted:Object.create(null)};
 for(const r of rows){if(!r||typeof r.id!=="string")continue;if(r.deletedAt)data.deleted[r.id]=r.deletedAt;else if(r.item)data.items[r.id]=r.item;}
 return data;
}
function delta(before,after){
 const keys=new Set([...Object.keys(before.items),...Object.keys(before.deleted),...Object.keys(after.items),...Object.keys(after.deleted)]),changes=[];
 for(const id of keys)if(before.items[id]!==after.items[id]||before.deleted[id]!==after.deleted[id])changes.push({id,row:recordFrom(after,id)});
 return changes;
}
function conflict(){const e=Error("The library changed in another tab. Your changes were not overwritten; please retry.");e.name="StorageConflictError";return e}
function transaction(connection,stores,mode,action){
 return new Promise((resolve,reject)=>{
  let tx,result,reason=null;
  try{tx=connection.transaction(stores,mode)}catch(e){reject(e);return}
  // Resolve only on the transaction's actual commit, never on an individual request success.
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>{};tx.onabort=()=>reject(reason||tx.error||Error("IndexedDB transaction aborted"));
  const finish=v=>{result=v},fail=e=>{reason=e;try{tx.abort()}catch{reject(e)}};
  try{action(tx,finish,fail)}catch(e){fail(e)}
 })
}
async function open(legacy,legacyBackup){
 const connection=await openConnection();
 const initialize=()=>transaction(connection,["records","meta","snapshots"],"readwrite",(tx,finish,fail)=>{
  const rs=tx.objectStore("records"),meta=tx.objectStore("meta"),snap=tx.objectStore("snapshots"),revReq=meta.get("revision");
  revReq.onsuccess=()=>{
   try{
    const revision=revReq.result;
    const allReq=rs.getAll();
    allReq.onsuccess=()=>{
     try{
      const before=dataset(allReq.result),data=dataset(allReq.result);
      // Import every existing record once. If an older tab has written another legacy
      // snapshot, only accept newer records/tombstones, never resurrect a newer deletion.
      if(legacy){
       for(const id of new Set([...Object.keys(legacy.items||{}),...Object.keys(legacy.deleted||{})])){
        const old=recordFrom(legacy,id),current=recordFrom(data,id);
        if(old&&(!current||recordTime(old)>recordTime(current))){if(old.item){data.items[id]=old.item;delete data.deleted[id]}else{delete data.items[id];data.deleted[id]=old.deletedAt}}
       }
      }
      const changes=delta(before,data),next=Number.isSafeInteger(revision)?revision+(changes.length?1:0):1;
      for(const x of changes)x.row?rs.put(x.row):rs.delete(x.id);
      if(next!==revision)meta.put(next,"revision");
      // Keep the existing daily snapshot; never replace a newer IndexedDB backup with an older one.
      if(legacyBackup){const br=snap.get("daily");br.onsuccess=()=>{try{if(!br.result||String(legacyBackup.at||"")>String(br.result.at||""))snap.put(legacyBackup,"daily")}catch(e){fail(e)}}}
      finish({data,revision:next,migrated:!!legacy});
     }catch(e){fail(e)}
    };
   }catch(e){fail(e)}
  };
 });
 let initial;
 try{initial=await initialize()}catch(e){connection.close();throw e}
 function load(){
  return transaction(connection,["records","meta"],"readonly",(tx,finish,fail)=>{
   const a=tx.objectStore("records").getAll(),b=tx.objectStore("meta").get("revision");let rows,rev,done=0;
   const end=()=>{if(++done===2){if(!Number.isSafeInteger(rev))return fail(Error("Local database is not initialized"));finish({data:dataset(rows),revision:rev})}};
   a.onsuccess=()=>{rows=a.result;end()};b.onsuccess=()=>{rev=b.result;end()};
  })
 }
 function commit(changes,expectedRevision){
  if(!changes.length)return Promise.resolve(expectedRevision);
  return transaction(connection,["records","meta"],"readwrite",(tx,finish,fail)=>{
   const meta=tx.objectStore("meta"),rs=tx.objectStore("records"),req=meta.get("revision");
   req.onsuccess=()=>{try{if(req.result!==expectedRevision)return fail(conflict());for(const x of changes)x.row?rs.put(x.row):rs.delete(x.id);const next=expectedRevision+1;meta.put(next,"revision");finish(next)}catch(e){fail(e)}};
  })
 }
 function backup(value,force=false){
  return transaction(connection,["snapshots"],"readwrite",(tx,finish,fail)=>{
   const snap=tx.objectStore("snapshots"),r=snap.get("daily");
   r.onsuccess=()=>{try{if(!force&&r.result&&Date.parse(value.at)-Date.parse(r.result.at)<86400000){finish(false);return}snap.put(value,"daily");finish(true)}catch(e){fail(e)}};
  })
 }
 function getBackup(){return transaction(connection,["snapshots"],"readonly",(tx,finish)=>{const r=tx.objectStore("snapshots").get("daily");r.onsuccess=()=>finish(r.result||null)})}
 return {initial,load,commit,backup,getBackup,close:()=>connection.close()};
}
// Temporary sessions never open IndexedDB or write any browser storage.
async function openTemporary(){
 let records=new Map(),revision=1,closed=false;
 function check(){if(closed)throw Error("Temporary session has ended")}
 function load(){check();return Promise.resolve({data:dataset([...records.values()]),revision})}
 async function commit(changes,expectedRevision){
  check();if(expectedRevision!==revision)throw conflict();
  for(const x of changes)x.row?records.set(x.id,x.row):records.delete(x.id);
  if(changes.length)revision++;return revision;
 }
 return {initial:await load(),load,commit,backup:async()=>false,getBackup:async()=>null,close:()=>{closed=true;records.clear()}};
}
root.WatchHistoryStorage={open,openTemporary,delta,recordFrom,dataset};
})(window);
