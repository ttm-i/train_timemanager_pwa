const cacheName = `train-timetable-${self.registration.scope}-v15`;
const entry = './index.html?v=15';
const assets = [entry, './style.css?v=15', './app.js?v=15', './manifest.webmanifest?v=15',
  './icon-192.png', './icon-512.png', './timeline.mjs?v=15', './schedule.mjs?v=15',
  './settings.mjs?v=15', './management.mjs?v=15', './updates.mjs?v=15', './backup.mjs?v=15', './time-wheel.mjs?v=15', './holidays.json?v=15', './holiday-csv.mjs?v=15', './holiday-editor.mjs?v=15'];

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
