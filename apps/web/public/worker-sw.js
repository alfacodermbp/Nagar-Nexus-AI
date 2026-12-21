const cacheName = "nagar-public-v1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(["/field-offline.html", "/mark.svg"]))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.mode === "navigate" &&
    u.origin === location.origin &&
    u.pathname === "/"
  )
    e.respondWith(
      fetch(e.request).catch(() => caches.match("/field-offline.html")),
    );
});
