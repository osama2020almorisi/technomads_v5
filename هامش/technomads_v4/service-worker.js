/* TechNomads — resilient offline-first shell */
"use strict";

const CACHE_PREFIX = "technomads-";
const CACHE_NAME = "technomads-v5-shell";
const OFFLINE_URL = "/offline.html";

const APP_SHELL = [
  "/",
  "/index.html",
  "/about.html",
  "/services.html",
  "/portfolio.html",
  "/team.html",
  "/contact.html",
  "/pricing.html",
  "/faq.html",
  "/privacy.html",
  "/terms.html",
  "/projects-index.html",
  "/404.html",
  "/offline.html",
  "/manifest.json",
  "/en/index.html",
  "/en/about.html",
  "/en/services.html",
  "/en/portfolio.html",
  "/en/team.html",
  "/en/contact.html",
  "/en/pricing.html",
  "/en/faq.html",
  "/en/privacy.html",
  "/en/terms.html",
  "/entertainment/play.html",
  "/entertainment/memory-game.html",
  "/entertainment/the-age.html",
  "/entertainment/code-lab.html",
  "/entertainment/color-generator.html",
  "/entertainment/image-editor.html",
  "/entertainment/quiz-game.html",
  "/assets/css/base/animations.css",
  "/assets/css/base/reset.css",
  "/assets/css/base/typography.css",
  "/assets/css/base/utilities.css",
  "/assets/css/base/variables.css",
  "/assets/css/components/back-to-top.css",
  "/assets/css/components/buttons.css",
  "/assets/css/components/cards.css",
  "/assets/css/components/chat-widget.css",
  "/assets/css/components/cookie-banner.css",
  "/assets/css/components/footer.css",
  "/assets/css/components/forms.css",
  "/assets/css/components/install-prompt.css",
  "/assets/css/components/loader.css",
  "/assets/css/components/mobile-bottom-nav.css",
  "/assets/css/components/navbar.css",
  "/assets/css/components/section-header.css",
  "/assets/css/components/share-buttons.css",
  "/assets/css/main.css",
  "/assets/css/pages/404.css",
  "/assets/css/pages/about.css",
  "/assets/css/pages/contact.css",
  "/assets/css/pages/faq.css",
  "/assets/css/pages/home.css",
  "/assets/css/pages/legal.css",
  "/assets/css/pages/portfolio.css",
  "/assets/css/pages/pricing.css",
  "/assets/css/pages/projects-index.css",
  "/assets/css/pages/services.css",
  "/assets/css/pages/team.css",
  "/assets/js/core/config.js",
  "/assets/js/core/events.js",
  "/assets/js/core/storage.js",
  "/assets/js/main.js",
  "/assets/js/modules/accessibility.js",
  "/assets/js/modules/analytics.js",
  "/assets/js/modules/animations.js",
  "/assets/js/modules/chat.js",
  "/assets/js/modules/cookies.js",
  "/assets/js/modules/counters.js",
  "/assets/js/modules/footer-enhancer.js",
  "/assets/js/modules/form-validation.js",
  "/assets/js/modules/language.js",
  "/assets/js/modules/lazy-load.js",
  "/assets/js/modules/mobile-nav.js",
  "/assets/js/modules/navbar.js",
  "/assets/js/modules/newsletter.js",
  "/assets/js/modules/offline-detect.js",
  "/assets/js/modules/pwa-install.js",
  "/assets/js/modules/search.js",
  "/assets/js/modules/share.js",
  "/assets/js/modules/theme-toggle.js",
  "/assets/js/portfolio.js",
  "/assets/js/utils/dom.js",
  "/assets/js/utils/helpers.js",
  "/assets/js/utils/validation.js",
  "/assets/fonts/tajawal/fonts.css",
  "/assets/images/icons/favicon.svg",
  "/assets/images/icons/icon-192.png",
  "/assets/images/icons/icon-512.png",
  "/assets/images/icons/icon-96.svg",
  "/assets/images/logo/logo-icon.svg",
  "/assets/images/logo/logo-white.svg",
  "/assets/images/og/og-1.png",
  "/assets/images/illustrations/offline.svg",
  "/assets/images/hero/hero-illustration.svg",
  "/assets/images/hero/hero-bg.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const results = await Promise.allSettled(APP_SHELL.map(async (url) => {
      const response = await fetch(url, { cache: "reload" });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
      await cache.put(url, response);
    }));
    const failed = results.map((result, index) =>
      result.status === "rejected" ? APP_SHELL[index] : null
    ).filter(Boolean);
    if (failed.length) console.warn("[TechNomads SW] Uncached resources:", failed);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) =>
      key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME
    ).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request)) ||
          (await cache.match(url.pathname)) ||
          (await cache.match(OFFLINE_URL)) ||
          new Response("أنت غير متصل بالإنترنت.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request) || await cache.match(url.pathname);
    if (cached) {
      event.waitUntil(fetch(request).then((response) => {
        if (response.ok && response.type === "basic") return cache.put(request, response.clone());
      }).catch(() => {}));
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") await cache.put(request, response.clone());
      return response;
    } catch {
      return new Response("المحتوى غير متاح دون اتصال.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});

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
