const cacheName = "nagar-public-v2";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll(["/field-offline.html", "/mark.svg", "/field-store.mjs"]),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin === location.origin &&
    ["/field-offline.html", "/field-store.mjs"].includes(u.pathname)
  ) {
    e.respondWith(
      caches
        .open(cacheName)
        .then((c) => c.match(u.pathname))
        .then((hit) => hit || fetch(e.request)),
    );
    return;
  }
  if (
    e.request.mode === "navigate" &&
    u.origin === location.origin &&
    u.pathname === "/"
  )
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.open(cacheName).then((c) => c.match("/field-offline.html")),
      ),
    );
});
