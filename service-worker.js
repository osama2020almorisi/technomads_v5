/* TechNomads Service Worker — PWA / Offline support */
"use strict";

const CACHE_PREFIX = "technomads-";
const CACHE_NAME = "technomads-v4-shell";
const OFFLINE_URL = "/offline.html";

/*
 * Paths below were checked against the current repository tree.
 * Same-origin GET resources are cached dynamically after successful responses.
 */
const APP_SHELL = [
  "/",
  "/index.html",
  "/offline.html",
  "/404.html",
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
  "/manifest.json",
  "/assets/fonts/tajawal/fonts.css",
  "/assets/css/main.css",
  "/assets/css/pages/home.css",
  "/assets/css/pages/portfolio.css",
  "/assets/js/main.js",
  "/assets/js/portfolio.js",
  "/assets/images/icons/favicon.svg",
  "/assets/images/icons/icon-192.png",
  "/assets/images/icons/icon-512.png",
  "/assets/images/logo/logo-icon.svg",
  "/assets/images/logo/logo-white.svg",
  "/assets/images/og/og-1.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const results = await Promise.allSettled(
      APP_SHELL.map((url) => cache.add(url))
    );
    const failed = results
      .map((result, index) => result.status === "rejected" ? APP_SHELL[index] : null)
      .filter(Boolean);

    if (failed.length) {
      console.warn("[TechNomads SW] Some shell assets could not be cached:", failed);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request))
          || (await cache.match(OFFLINE_URL))
          || (await cache.match("/index.html"))
          || new Response("أنت غير متصل بالإنترنت. يرجى التحقق من الاتصال والمحاولة مجدداً.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    if (cached) {
      event.waitUntil(
        fetch(request).then((response) => {
          if (response && response.ok && response.type === "basic") {
            return cache.put(request, response.clone());
          }
        }).catch(() => {})
      );
      return cached;
    }

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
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
  const target = event.notification.data && event.notification.data.url
    ? event.notification.data.url
    : "/";
  event.waitUntil(self.clients.openWindow(target));
});
