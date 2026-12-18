const CACHE='sanhan-app-v2';
const CORE=['./login.html','./dashboard.html','./schools.html','./school-detail.html','./employees.html','./users.html','./reports.html','./backups.html','./audit.html','./settings.html','./css/style.css','./css/print.css','./js/config.js','./js/api.js','./js/auth.js','./js/ui.js','./js/app.js','./js/offline.js','./manifest.webmanifest','./icons/icon.svg'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(CORE);const vendor=await caches.open(CACHE+'-vendor');for(const url of ['https://cdn.jsdelivr.net/npm/chart.js','https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js']){try{const req=new Request(url,{mode:'no-cors'}),res=await fetch(req);await vendor.put(req,res)}catch(e){console.warn('تعذر تخزين مكتبة خارجية:',url)}}await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k!==CACHE+'-vendor').map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;
 const url=new URL(req.url);
 if(url.origin===self.location.origin){
  event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const fresh=await fetch(req);if(fresh.ok)cache.put(req,fresh.clone());return fresh}catch{const hit=await cache.match(req);if(hit)return hit;if(req.mode==='navigate')return cache.match('./login.html');throw new Error('offline')}})());
 }else if(url.hostname==='cdn.jsdelivr.net'){
  event.respondWith((async()=>{const cache=await caches.open(CACHE+'-vendor');const hit=await cache.match(req);if(hit)return hit;try{const res=await fetch(req);if(res.ok)cache.put(req,res.clone());return res}catch{ return new Response('مكتبة غير متاحة دون اتصال بعد. افتح الصفحة مرة واحدة مع الإنترنت.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}})());
 }
});
