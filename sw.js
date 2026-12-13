const CACHE='watch-history-shell-v49';
const POSTERS='watch-history-posters-v1';
const SHELL=['./','./index.html','./watch-storage.js?v=2','./watch-app-v26.js?v=device-mode-v49','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const POSTER_HOSTS=new Set(['image.tmdb.org','static.tvmaze.com','images.tvmaze.com']);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('watch-history-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function posterResponse(request){
  const cache=await caches.open(POSTERS);
  const found=await cache.match(request);if(found)return found;
  const response=await fetch(request);
  if(response.ok||response.type==='opaque'){
    try{await cache.put(request,response.clone());const keys=await cache.keys();await Promise.all(keys.slice(0,Math.max(0,keys.length-150)).map(k=>cache.delete(k)))}catch{}
  }
  return response;
}
function nonPersistent(url){
 try{return ['temporary','choose'].includes(new URL(url).searchParams.get('device'))}catch{return false}
}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  const poster=e.request.destination==='image'&&u.protocol==='https:'&&POSTER_HOSTS.has(u.hostname);
  const scoped=u.origin===self.location.origin&&u.pathname.startsWith(new URL(self.registration.scope).pathname);
  if(!poster&&!scoped)return;
  e.respondWith((async()=>{
   const client=e.clientId?await self.clients.get(e.clientId):null;
   if(nonPersistent(e.request.url)||nonPersistent(client?.url))return fetch(e.request,{cache:'no-store'});
   if(poster)return posterResponse(e.request).catch(()=>fetch(e.request));
   try{const r=await fetch(e.request);if(r.ok){try{const cache=await caches.open(CACHE);await cache.put(e.request,r.clone())}catch{}}return r}
   catch{const cache=await caches.open(CACHE);return await cache.match(e.request,{ignoreSearch:e.request.mode==='navigate'})||(e.request.mode==='navigate'?await cache.match('./index.html'):null)||Response.error()}
  })());
});
