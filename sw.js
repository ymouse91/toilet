const CACHE='toilet-solo-public-0.2.0';
const FILES=["./","index.html","app.js","style.css","model.js","worker.js","manifest.webmanifest","raportit_01-24.json","landmarks.js","rules.js","data.js","levels.js","difficulty.js","generator.js","logo.svg","icons/icon.svg","icons/icon-192.png","icons/icon-512.png","icons/apple-touch-icon.png","icons/favicon.png","assets/laten-kalusteet.png"];
const urls=new Set(FILES.map(file=>new URL(file,self.registration.scope).pathname));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('toilet-solo-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method==='GET'&&u.origin===self.location.origin&&urls.has(u.pathname))event.respondWith(caches.open(CACHE).then(c=>c.match(event.request,{ignoreSearch:true})).then(hit=>hit||fetch(event.request)));});
