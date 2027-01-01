const CACHE_NAME = "__CACHE_NAME__";
const PRECACHE = __PRECACHE__;
const CACHE_PREFIX = "qr-studio-";
const SHELL = "/";

// No skipWaiting: a new version takes over once every tab is closed, so one page never mixes builds.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // "reload" bypasses the HTTP cache, which could otherwise hand a new version stale unhashed files.
      .then((cache) => cache.addAll(PRECACHE.map((path) => new Request(path, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});

// Only this version's cache is read, so a waiting version's files never leak into the running one.
async function fromCache(path) {
  const cache = await caches.open(CACHE_NAME);
  return cache.match(path, { ignoreSearch: true, ignoreVary: true });
}

// Nothing is written at runtime: uploads, payloads, blob: and data: URLs can never be stored.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }
  if (request.mode === "navigate") {
    if (url.pathname === SHELL) {
      event.respondWith(fetch(request).catch(async (error) => (await fromCache(SHELL)) ?? Promise.reject(error)));
    }
    return;
  }
  if (PRECACHE.includes(url.pathname) && !url.search) {
    event.respondWith(fromCache(url.pathname).then((cached) => cached ?? fetch(request)));
  }
});
