self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('chefone-shell-') && key !== VERSION)
      .map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

const urls = new Set(FILES.map((file) => new URL(file, self.registration.scope).href));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /\/api\/|\/uploads\//.test(url.pathname)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(VERSION);
      return cache.match(new URL('index.html', self.registration.scope));
    }));
  } else if (urls.has(url.href)) {
    event.respondWith(caches.open(VERSION).then(async (cache) => await cache.match(url.href, { ignoreVary: true }) || fetch(request)));
  }
});
