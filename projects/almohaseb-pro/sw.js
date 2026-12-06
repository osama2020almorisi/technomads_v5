/* المحاسب المالي Pro — Service Worker (مسارات نسبية تعمل في أي مجلد) */
const CACHE = 'almohaseb-pro-v2.0.1';
const CORE = ['./', './index.html', './manifest.webmanifest', './assets/css/app.css',
  './assets/js/store.js', './assets/js/ui.js', './assets/js/app.js', './assets/js/views-main.js', './assets/js/views-docs.js', './assets/js/views-more.js',
  './assets/icons/favicon.svg', './assets/icons/icon-192.png', './assets/icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', cp)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  // stale-while-revalidate للملفات المحلية والمكتبات والخطوط
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
