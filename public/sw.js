/* Geneza HRMS service worker.
 *
 * Caching policy (deliberately conservative, this app serves private employee data):
 *  - Precache ONLY the static offline fallback page and app icons.
 *  - Cache-first for immutable, content-hashed build assets (/_next/static/*) and icons.
 *  - Navigations are network-only. If the network fails, the offline fallback page is shown.
 *    Authenticated HTML is NEVER written to a cache.
 *  - Everything else (API routes, server actions, RSC payloads, documents, payslips, non-GET,
 *    cross-origin) is NOT intercepted and goes straight to the network.
 *
 * Bump CACHE_VERSION to invalidate old caches.
 */
const CACHE_VERSION = "v1";
const STATIC_CACHE = "geneza-hrms-static-" + CACHE_VERSION;
const CACHE_PREFIX = "geneza-hrms-";
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];

function isCacheableStaticAsset(url) {
    return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
}

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)));
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((names) =>
                Promise.all(
                    names
                        .filter((name) => name.startsWith(CACHE_PREFIX) && name !== STATIC_CACHE)
                        .map((name) => caches.delete(name)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === "navigate") {
        event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
        return;
    }

    if (isCacheableStaticAsset(url)) {
        event.respondWith(
            caches.match(request).then((cached) => {
                if (cached) return cached;
                return fetch(request).then((response) => {
                    if (response.ok) {
                        const copy = response.clone();
                        caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
                    }
                    return response;
                });
            }),
        );
    }
});
