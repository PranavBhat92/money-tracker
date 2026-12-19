// Service worker: makes Money Tracker an installable app that also opens offline.
// The page is fetched from the network first, so a new publish shows up on the next
// online visit; the cached copy is used only when the network fails or takes over 4 s.
// Only same-site GET requests are handled: Google sign-in and Sheets/Drive calls always
// go straight to the network, so money data is never cached.
const CACHE = 'money-tracker-v1';
const BASE = '/money-tracker/';
const PRECACHE = ['', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png'].map(p => BASE + p);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('money-tracker-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  e.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const fromNet = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
  const cached = await cache.match(req, { ignoreSearch: true });
  if (!cached) return fromNet;
  const timeout = new Promise(resolve => setTimeout(() => resolve(cached), 4000));
  return Promise.race([fromNet.catch(() => cached), timeout]);
}
