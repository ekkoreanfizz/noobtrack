/*
 * Noobtrack service worker: keeps the app itself (pages, scripts, fonts) on this
 * device so that the installed app opens even when the local server is stopped.
 * Your data never goes through here: it stays in the browser's storage.
 * Prices, search and rates (/api/…) always go to the network.
 */
const CACHE = 'noobtrack-app-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Pages: network first (latest version), then the copy kept on this device.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; })
      .catch(() => caches.match('/').then((r) => r || Response.error())));
    return;
  }
  // Built files have a content hash in their name: the cached copy is always right.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
