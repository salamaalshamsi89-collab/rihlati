// Service Worker: يعمل التطبيق دون اتصال ويعرض الإشعارات، ويستقبل Web Push لاحقاً (المرحلة 4)
const CACHE = "rihla-v4";
const ASSETS = ["./", "index.html", "css/styles.css", "js/config.js", "js/habits.js", "js/dates.js", "js/store.js",
  "js/reports.js", "js/export.js", "js/notify.js", "js/app.js", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "manifest.webmanifest"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

// الشبكة أولاً لملفات التطبيق (لتصل التحديثات فوراً) ثم النسخة المخزنة عند انقطاع الاتصال
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});

self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch (x) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "رحلتي إلى الله", { body: d.body || "حان وقت وِردك اليومي", icon: "icons/icon-192.png", dir: "rtl", lang: "ar", data: { url: d.url || "./#/today" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || "./#/today";
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(cs => { for (const c of cs) { if ("focus" in c) return c.focus(); } return self.clients.openWindow(target); }));
});
