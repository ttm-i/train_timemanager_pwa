const cacheName = `train-timetable-${self.registration.scope}-v1`;
const assets = ['./', './index.html', './style.css', './app.js', './manifest.webmanifest',
  './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets)));
});

self.addEventListener('activate', (event) => {
  const prefix = `train-timetable-${self.registration.scope}-`;
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)),
  )));
});

const assetUrls = new Set(assets.map((asset) => new URL(asset, self.registration.scope).href));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && assetUrls.has(event.request.url)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
  } else if (assetUrls.has(event.request.url)) {
    event.respondWith(caches.match(event.request).then((cached) => cached ?? fetch(event.request)));
  }
});
