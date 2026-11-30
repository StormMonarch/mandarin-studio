const prefix = 'mandarin-studio:' + self.registration.scope + ':';
const current = prefix + '__BUILD__';
const core = /* CORE */ [];
const scope = new URL(self.registration.scope);
const index = new URL('index.html', scope).href;
const urls = new Set(core.map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(current);
    try {
      await cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })));
    } catch (error) {
      await caches.delete(current);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(key => key.startsWith(prefix) && key !== current).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'activate') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope.href)) return;
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(current).then(cache => cache.match(index)).then(response => response ?? fetch(request)));
  } else if (urls.has(request.url)) {
    event.respondWith(caches.open(current).then(cache => cache.match(request)).then(response => response ?? fetch(request)));
  }
});
