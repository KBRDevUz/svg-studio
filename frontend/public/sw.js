const CACHE = "svg-studio-v2";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const url = new URL("./", self.location);
      const response = await fetch(url);
      if (!response.ok) throw Error("App shell unavailable");
      await cache.put(url, response.clone());
      const html = await response.text();
      const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
        .map((m) => new URL(m[1], url))
        .filter((u) => u.origin === url.origin);
      await cache.addAll([...assets, new URL("logo.webp", url), new URL("logo-192.png", url), new URL("logo-512.png", url)]);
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
  if (event.request.method !== "GET" || url.origin !== self.location.origin)
    return;
  event.respondWith(
    fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE);
      return (
        (await cache.match(event.request)) ||
        (event.request.mode === "navigate"
          ? await cache.match(new URL("./", self.location))
          : undefined) ||
        Response.error()
      );
    }),
  );
});
