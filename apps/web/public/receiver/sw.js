const key = "nexus-passive-1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) => c.addAll(["./index.html", "./read.js"]))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (
    ["index.html", "read.js"].some(
      (path) => e.request.url === new URL(path, self.registration.scope).href,
    )
  )
    e.respondWith(
      caches
        .open(key)
        .then((c) => c.match(e.request))
        .then((hit) => hit || fetch(e.request)),
    );
});
