// P14a: cache downloaded immutable texture variants and version-pinned Three.js only.
// No HTML or game JS is intercepted. No install-time prefetch or offline-page promise.
const PREFIX='ju-cruise-assets-',CACHE=PREFIX+'21dcca9b7e32e210e109';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url),base=new URL(self.registration.scope);
 if(req.method!=='GET'||u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return;
 const rel=u.pathname.slice(base.pathname.length);
 if(!/^assets\/(?:terrain|urban)\/p14a\/(?:512|1024)\/[a-z]+-(?:color|normal)\.jpg$/.test(rel)&&!/^assets\/vendor\/three\/(?:build|examples\/jsm)\//.test(rel))return;
 event.respondWith((async()=>{let cache;try{cache=await caches.open(CACHE);const hit=await cache.match(req);if(hit)return hit;}catch(_){}const res=await fetch(req);if(cache&&res.ok&&res.type==='basic'){try{await cache.put(req,res.clone());const keys=await cache.keys();for(const k of keys.slice(0,Math.max(0,keys.length-64)))await cache.delete(k);}catch(_){}}return res;})());
});
