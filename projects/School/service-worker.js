/* =====================================================================
   service-worker.js
   تشغيل التطبيق بدون إنترنت (Offline-First)
   - تخزين مسبق لكل ملفات التطبيق (HTML, CSS, JS, الخطوط, الأيقونات)
   - استراتيجية: الكاش أولاً ثم الشبكة، مع تحديث الكاش في الخلفية
   - صفحات التنقل: index.html ثم offline.html عند الفشل
   ملاحظة: يعمل فقط عند فتح التطبيق عبر http(s) أو localhost وليس file://
   ===================================================================== */
'use strict';

const CACHE_VERSION = 'v1.0.0';
const CACHE_NAME = 'sms-yemen-' + CACHE_VERSION;

const PRECACHE_URLS = [
  './',
  './index.html',
  './offline.html',
  './style.css',
  './responsive.css',
  './manifest.json',
  './js/database.js',
  './js/auth.js',
  './js/ui.js',
  './js/app.js',
  './js/modules/schools.js',
  './js/modules/teachers.js',
  './js/modules/students.js',
  './js/modules/attendance.js',
  './js/modules/grades.js',
  './assets/fonts/Cairo-Variable.ttf',
  './assets/fonts/Tajawal-Regular.ttf',
  './assets/fonts/Tajawal-Medium.ttf',
  './assets/fonts/Tajawal-Bold.ttf',
  './assets/icons/icon.svg',
  './assets/icons/icon-maskable.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-192.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png',
  './assets/images/logo.svg'
];

/* ---------- التثبيت: تخزين الملفات مسبقاً ---------- */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // تخزين كل ملف على حدة حتى لا يفشل التثبيت بسبب ملف واحد
      return Promise.all(PRECACHE_URLS.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function (err) {
          console.warn('[SW] تعذّر تخزين', url, err);
        });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

/* ---------- التفعيل: حذف الإصدارات القديمة ---------- */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf('sms-yemen-') === 0 && key !== CACHE_NAME) {
          return caches.delete(key);
        }
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

/* ---------- الرسائل من التطبيق ---------- */
self.addEventListener('message', function (event) {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return caches.delete(k); }));
      })
    );
  } else if (data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: CACHE_VERSION });
  }
});

/* ---------- الطلبات ---------- */
function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function putInCache(request, response) {
  if (!response || response.status !== 200 || response.type === 'opaque') return response;
  const copy = response.clone();
  caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
  return response;
}

// صفحات التنقل: الكاش أولاً (التطبيق يعمل بالكامل محلياً) مع تحديث في الخلفية
function handleNavigation(request) {
  return caches.match('./index.html').then(function (cached) {
    const network = fetch(request).then(function (response) {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put('./index.html', copy); });
      }
      return response;
    }).catch(function () { return null; });

    if (cached) {
      network.catch(function () { return null; });
      return cached;
    }
    return network.then(function (response) {
      if (response) return response;
      return caches.match('./offline.html');
    });
  });
}

// بقية الملفات: الكاش أولاً، ثم الشبكة، مع تحديث الكاش في الخلفية (stale-while-revalidate)
function handleAsset(request) {
  return caches.match(request, { ignoreSearch: true }).then(function (cached) {
    const network = fetch(request).then(function (response) {
      return putInCache(request, response);
    }).catch(function () { return null; });

    if (cached) return cached;
    return network.then(function (response) {
      if (response) return response;
      if (request.destination === 'document') return caches.match('./offline.html');
      return new Response('', { status: 504, statusText: 'Offline' });
    });
  });
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!isSameOrigin(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request));
});
