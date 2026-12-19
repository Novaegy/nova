/* Nova service worker — network-first, cache only as an offline fallback.
   keys.js is never cached and always comes from the network. */
const CACHE = 'nova-shell-v2';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fresh(req) {
  return fetch(new Request(req, { cache: 'no-store' }));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* API calls go straight to the network */

  /* المفتاح: من الشبكة بس، عمره ما يتكاش ولا يتقرا من نسخة قديمة */
  if (url.pathname.endsWith('/keys.js')) {
    e.respondWith(
      fresh(req).catch(() =>
        new Response('window.NOVA_GROQ_KEY = "";\n', {
          status: 200,
          headers: { 'Content-Type': 'application/javascript' }
        })
      )
    );
    return;
  }

  /* الصفحة نفسها: من الشبكة من غير كاش */
  if (req.mode === 'navigate') {
    e.respondWith(
      fresh(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
  );
});
