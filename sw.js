const cacheName = `train-timetable-${self.registration.scope}-v14`;
const entry = './index.html?v=14';
const assets = [entry, './style.css?v=14', './app.js?v=14', './manifest.webmanifest?v=14',
  './icon-192.png', './icon-512.png', './timeline.mjs?v=14', './schedule.mjs?v=14',
  './settings.mjs?v=14', './management.mjs?v=14', './updates.mjs?v=14', './backup.mjs?v=14', './time-wheel.mjs?v=14', './holidays.json?v=14', './holiday-csv.mjs?v=14'];

self.addEventListener('install', (event) => {
  const requests = assets.map((asset) => new Request(new URL(asset, self.registration.scope), { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  const prefix = `train-timetable-${self.registration.scope}-`;
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});

const assetUrls = new Set(assets.map((asset) => new URL(asset, self.registration.scope).href));
const pageUrls = new Set(['./', './index.html'].map((page) => new URL(page, self.registration.scope).href));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && pageUrls.has(event.request.url)) {
    event.respondWith(caches.open(cacheName).then((cache) => cache.match(entry))
      .then((cached) => cached ?? fetch(event.request)));
  } else if (assetUrls.has(event.request.url)) {
    event.respondWith(caches.open(cacheName).then((cache) => cache.match(event.request))
      .then((cached) => cached ?? fetch(event.request)));
  }
});
