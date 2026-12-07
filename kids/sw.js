// Service Worker لتطبيق «أبطال رحلتي»: الشبكة أولاً ثم النسخة المخزّنة عند انقطاع الاتصال
const CACHE = "rihlati-kids-v1";
const ASSETS = ["./", "index.html", "css/kids.css", "js/stars.js", "js/store.js", "js/app.js", "../js/config.js", "../js/dates.js",
  "../vendor/supabase-2.120.0.js", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "manifest.webmanifest"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("rihlati-kids") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
