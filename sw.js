const cacheName = `train-timetable-${self.registration.scope}-v16`;
const entry = './index.html?v=16';
const assets = [entry, './style.css?v=16', './app.js?v=16', './manifest.webmanifest?v=16',
  './icon-192.png', './icon-512.png', './timeline.mjs?v=16', './schedule.mjs?v=16',
  './settings.mjs?v=16', './management.mjs?v=16', './updates.mjs?v=16', './backup.mjs?v=16', './time-wheel.mjs?v=16', './holidays.json?v=16', './holiday-csv.mjs?v=16', './holiday-editor.mjs?v=16'];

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
