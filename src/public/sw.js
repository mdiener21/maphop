"use strict";

// The build fills in both values (scripts/offline-shell-plugin.js), so every new
// build gets its own cache.
const CACHE_NAME = "maphop-__SHELL_VERSION__";
const SHELL_ASSETS = [/* __SHELL_ASSETS__ */];
const shellUrls = new Set(SHELL_ASSETS.map(({ url }) => url));

async function installShell() {
    const cache = await caches.open(CACHE_NAME);
    try {
        // "no-cache" revalidates copies in the HTTP cache. The integrity check rejects
        // files from another build, for example while a deployment is still uploading.
        await cache.addAll(SHELL_ASSETS.map(({ url, integrity }) =>
            new Request(url, { cache: "no-cache", integrity })
        ));
    } catch (error) {
        // Fail the install: the previous worker and its complete cache stay in use.
        await caches.delete(CACHE_NAME);
        throw error;
    }
    // Activate immediately without waiting for old tabs to close
    await self.skipWaiting();
}

self.addEventListener("install", (event) => {
    event.waitUntil(installShell());
});

self.addEventListener("activate", (event) => {
    // Delete caches from old versions
    event.waitUntil(
        caches.keys()
            .then((keys) =>
                Promise.all(
                    keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

// Shell files match by path, so "/index.html" and shared links ("/?lat=…&lng=…") open the app.
function getShellUrl(request) {
    const { pathname } = new URL(request.url);
    const url = pathname === "/index.html" ? "/" : pathname;
    return shellUrls.has(url) ? url : null;
}

self.addEventListener("fetch", (event) => {
    const { request } = event;

    // Only cache same-origin GET requests (app shell assets).
    // Cross-origin map tiles intentionally bypass the service worker so the
    // browser's built-in HTTP cache can honor provider cache headers.
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
        return;
    }

    // Network-first: try the network, fall back to the cache so the app
    // stays usable offline after the first visit.
    event.respondWith(
        caches.open(CACHE_NAME).then(async (cache) => {
            const shellUrl = getShellUrl(request);
            try {
                const response = await fetch(request);
                // The installed shell stays as one consistent build: a page from a newer
                // build would point to files this cache does not have.
                if (response.ok && !shellUrl && request.mode !== "navigate") {
                    event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
                }
                return response;
            } catch {
                const cached = await cache.match(shellUrl ?? request, { ignoreVary: true });
                if (cached) {
                    return cached;
                }
                return new Response("App is offline and this resource has not been cached yet.", {
                    status: 503,
                    headers: { "Content-Type": "text/plain" }
                });
            }
        })
    );
});
