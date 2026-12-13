// Retire Watch History's offline worker; leave other projects untouched.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('watch-history-shell-')||k.startsWith('watch-history-posters-')).map(k=>caches.delete(k)));
 await self.clients.claim();await self.registration.unregister();
})()));
