const CACHE = "svg-studio-dev";
const ASSETS = "__SVG_STUDIO_PRECACHE__";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      if (!Array.isArray(ASSETS))
        throw Error("Production precache manifest missing");
      const cache = await caches.open(CACHE);
      const base = new URL("./", self.location);
      await cache.addAll([base, ...ASSETS.map((path) => new URL(path, base))]);
      self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("svg-studio-") && name !== CACHE)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const base = new URL("./", self.location);
  if (
    event.request.method !== "GET" ||
    url.origin !== base.origin ||
    !url.pathname.startsWith(base.pathname)
  )
    return;
  // Precached application assets remain coherent with this service worker;
  // do not cache arbitrary API traffic or imported documents.
  const cachedPath = ASSETS.some(
    (path) => url.href === new URL(path, base).href,
  );
  if (!cachedPath && event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (event.request.mode === "navigate")
        return (await cache.match(base)) || fetch(event.request);
      return (await cache.match(event.request)) || fetch(event.request);
    })(),
  );
});
