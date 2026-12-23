/* WashDesk service worker.
 *
 * Goals: installable app, instant repeat loads, a friendly screen when the network is gone.
 * It deliberately does NOT cache data: API calls and Supabase requests always go to the network.
 *
 *  - /_next/static/*       content-hashed build files  -> cache first
 *  - icons, fonts, images  -> stale-while-revalidate
 *  - page navigations      -> network first; the last good copy (or /offline.html) when offline
 *  - /api/*, /track/*, other origins, non-GET -> untouched (always live)
 *
 * Bump VERSION to drop every old cache on the next visit.
 */
const VERSION = "v1";
const STATIC_CACHE = `washdesk-static-${VERSION}`;
const PAGE_CACHE = `washdesk-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/logo-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      for (const key of await caches.keys()) {
        if (key.startsWith("washdesk-") && !keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(handleNavigation(event, req, url));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (/\.(?:png|jpe?g|svg|webp|gif|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event, req));
  }
  // everything else (RSC payloads, /_next/image, ...) falls through to the network
});

async function handleNavigation(event, req, url) {
  // Live order-status pages are never served from cache: a stale status would mislead the customer.
  const cacheable = !url.pathname.startsWith("/track/");
  try {
    const res = await fetch(req);
    if (cacheable && res.ok && res.type === "basic") {
      const copy = res.clone();
      event.waitUntil(caches.open(PAGE_CACHE).then((cache) => cache.put(req, copy)));
    }
    return res;
  } catch {
    if (cacheable) {
      const cached = await caches.match(req, { cacheName: PAGE_CACHE, ignoreVary: true });
      if (cached) return cached;
    }
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

async function cacheFirst(req) {
  const cached = await caches.match(req, { cacheName: STATIC_CACHE });
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) {
    const copy = res.clone();
    caches.open(STATIC_CACHE).then((cache) => cache.put(req, copy));
  }
  return res;
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(req);
  const refresh = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => undefined);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  return (await refresh) || Response.error();
}
