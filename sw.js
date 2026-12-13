const CACHE='watch-history-shell-v46';
const POSTERS='watch-history-posters-v1';
const SHELL=['./','./index.html','./watch-storage.js?v=1','./watch-app-v26.js?v=quick-note-delete-v46','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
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
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  if(e.request.destination==='image'&&u.protocol==='https:'&&POSTER_HOSTS.has(u.hostname)){e.respondWith(posterResponse(e.request).catch(()=>fetch(e.request)));return}
  if(u.origin!==self.location.origin||!u.pathname.startsWith(new URL(self.registration.scope).pathname))return;
  e.respondWith(fetch(e.request).then(async r=>{if(r.ok){try{const cache=await caches.open(CACHE);await cache.put(e.request,r.clone())}catch{}}return r}).catch(async()=>{const cache=await caches.open(CACHE);return await cache.match(e.request,{ignoreSearch:e.request.mode==='navigate'})||(e.request.mode==='navigate'?await cache.match('./index.html'):null)||Response.error()}));
});
