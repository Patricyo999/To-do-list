"use strict";
/* Service worker: ukládá pouze soubory aplikace, aby fungovala offline.
   Data úkolů jsou v localStorage a sem se nedostanou. */
const CACHE = "to-do-list-pwa-v20";
const SHELL = [
  ".",
  "index.html",
  "styles.css?v=20",
  "app.js?v=20",
  "manifest.webmanifest",
  "icons/icon.svg"
];
/* PNG ikony jsou volitelné: dokud v repozitáři chybí, nesmí jejich
   absence shodit instalaci service workeru a tím i offline režim. */
const OPTIONAL = [
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(SHELL);
      await Promise.allSettled(OPTIONAL.map((url) => cache.add(url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.ok && new URL(event.request.url).origin === self.location.origin) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached || caches.match("index.html"));
      return cached || network;
    })
  );
});
