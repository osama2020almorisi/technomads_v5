/* ============================================================
   TechNomads Service Worker v5 — دعم كامل للعمل بدون إنترنت
   - Precache شامل لكل ملفات CSS/JS/الصور/الخطوط
   - Network-First للصفحات + Cache-First للأصول
   - Fallback إلى offline.html عند فشل الشبكة
   ============================================================ */
"use strict";

const CACHE_VERSION = "v5";
const CACHE_PREFIX  = "technomads-";
const CACHE_NAME    = `${CACHE_PREFIX}${CACHE_VERSION}`;
const OFFLINE_URL   = "/offline.html";

/* ===== الصفحات التي ستخزن مسبقاً ===== */
const PRECACHE_PAGES = [
  "/",
  "/index.html",
  "/about.html",
  "/services.html",
  "/portfolio.html",
  "/team.html",
  "/pricing.html",
  "/faq.html",
  "/contact.html",
  "/privacy.html",
  "/terms.html",
  "/projects-index.html",
  "/offline.html",
  "/404.html"
];

/* ===== ملفات CSS الأساسية ===== */
const PRECACHE_CSS = [
  "/assets/css/main.css",
  "/assets/css/base/reset.css",
  "/assets/css/base/variables.css",
  "/assets/css/base/typography.css",
  "/assets/css/base/utilities.css",
  "/assets/css/base/animations.css",
  "/assets/css/components/navbar.css",
  "/assets/css/components/buttons.css",
  "/assets/css/components/cards.css",
  "/assets/css/components/footer.css",
  "/assets/css/components/section-header.css",
  "/assets/css/components/mobile-bottom-nav.css",
  "/assets/css/components/back-to-top.css",
  "/assets/css/components/chat-widget.css",
  "/assets/css/components/cookie-banner.css",
  "/assets/css/components/install-prompt.css",
  "/assets/css/components/loader.css",
  "/assets/css/components/share-buttons.css",
  "/assets/css/components/forms.css",
  "/assets/css/pages/home.css",
  "/assets/css/pages/services.css",
  "/assets/css/pages/contact.css",
  "/assets/css/pages/portfolio.css",
  "/assets/css/pages/about.css",
  "/assets/css/pages/team.css",
  "/assets/css/pages/pricing.css",
  "/assets/css/pages/faq.css",
  "/assets/css/pages/404.css",
  "/assets/css/pages/legal.css",
  "/assets/css/pages/projects-index.css"
];

/* ===== ملفات JS الأساسية والوحدات ===== */
const PRECACHE_JS = [
  "/assets/js/main.js",
  "/assets/js/core/config.js",
  "/assets/js/core/events.js",
  "/assets/js/core/storage.js",
  "/assets/js/modules/navbar.js",
  "/assets/js/modules/counters.js",
  "/assets/js/modules/animations.js",
  "/assets/js/modules/theme-toggle.js",
  "/assets/js/modules/language.js",
  "/assets/js/modules/form-validation.js",
  "/assets/js/modules/newsletter.js",
  "/assets/js/modules/share.js",
  "/assets/js/modules/pwa-install.js",
  "/assets/js/modules/offline-detect.js",
  "/assets/js/modules/analytics.js",
  "/assets/js/modules/chat.js",
  "/assets/js/modules/cookies.js",
  "/assets/js/modules/search.js",
  "/assets/js/modules/lazy-load.js",
  "/assets/js/modules/accessibility.js",
  "/assets/js/modules/mobile-nav.js",
  "/assets/js/modules/footer-enhancer.js",
  "/assets/js/utils/dom.js",
  "/assets/js/utils/helpers.js",
  "/assets/js/utils/validation.js"
];

/* ===== الخطوط والأيقونات والصور الأساسية ===== */
const PRECACHE_MEDIA = [
  "/assets/fonts/tajawal/fonts.css",
  "/manifest.json",
  "/assets/images/icons/favicon.svg",
  "/assets/images/icons/apple-touch-icon.svg",
  "/assets/images/icons/icon-192.png",
  "/assets/images/icons/icon-512.png",
  "/assets/images/icons/icon-96.svg",
  "/assets/images/logo/logo-icon.svg",
  "/assets/images/logo/logo-white.svg",
  "/assets/images/logo/logo.svg",
  "/assets/images/illustrations/offline.svg",
  "/assets/images/illustrations/404.svg",
  "/assets/images/og/og-1.png"
];

const ALL_ASSETS = [
  ...PRECACHE_PAGES,
  ...PRECACHE_CSS,
  ...PRECACHE_JS,
  ...PRECACHE_MEDIA
];

/* ===== INSTALL: تخزين كل الأصول ===== */
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // نستخدم Promise.allSettled حتى لا يوقفنا ملف مفقود
    const results = await Promise.allSettled(
      ALL_ASSETS.map((url) =>
        cache.add(new Request(url, { cache: "reload" })).catch((err) => {
          console.warn("[SW] فشل تخزين:", url, err?.message || err);
        })
      )
    );

    const failed = results
      .map((r, i) => (r.status === "rejected" ? ALL_ASSETS[i] : null))
      .filter(Boolean);

    if (failed.length) {
      console.warn(`[SW] ${failed.length} ملف لم يُخزن:`, failed);
    }

    await self.skipWaiting();
  })());
});

/* ===== ACTIVATE: حذف الكاشات القديمة ===== */
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

/* ===== MESSAGE: تخطي الانتظار عند طلب التحديث ===== */
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

/* ===== FETCH: استراتيجية ذكية ===== */
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  /* --- الصفحات (HTML) → Network-First + Cache + Offline Fallback --- */
  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (_) {
        const cache = await caches.open(CACHE_NAME);
        return (
          (await cache.match(req, { ignoreSearch: true })) ||
          (await cache.match(OFFLINE_URL)) ||
          (await cache.match("/index.html")) ||
          new Response("لا يوجد اتصال بالإنترنت", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          })
        );
      }
    })());
    return;
  }

  /* --- الأصول (CSS/JS/خطوط/صور) → Cache-First ثم شبكة --- */
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) {
      // تحديث خلفي صامت
      event.waitUntil(
        fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        }).catch(() => {})
      );
      return cached;
    }

    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (_) {
      return new Response("المحتوى غير متاح دون اتصال.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});

/* ===== PUSH NOTIFICATIONS (اختياري) ===== */
self.addEventListener("push", (event) => {
  const options = {
    body: event.data ? event.data.text() : "يوجد تحديث جديد من TechNomads",
    icon: "/assets/images/icons/icon-192.png",
    badge: "/assets/images/icons/icon-192.png",
    data: { url: "/" }
  };
  event.waitUntil(self.registration.showNotification("TechNomads", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(self.clients.openWindow(target));
});