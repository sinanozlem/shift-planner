var CACHE = "roster-5c3cb740", ASSETS = ["/", "/tr/", "/de/", "/es/", "/fr/", "/pt/", "/app.js?v=5c3cb740", "/engine.js?v=5c3cb740", "/license.js?v=5c3cb740", "/app.css?v=5c3cb740", "/icons/icon-192.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("roster-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// Sayfalar: önce ağ, yoksa önbellek. Diğer dosyalar: önce önbellek.
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(function (res) {
      var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, copy); }); return res;
    }).catch(function () { return caches.match(r).then(function (m) { return m || caches.match("/"); }); }));
  } else {
    e.respondWith(caches.match(r).then(function (m) { return m || fetch(r); }));
  }
});
