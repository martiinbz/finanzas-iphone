const cacheName = 'finanzas-shell-v1';
self.addEventListener('install', event => event.waitUntil((async () => {
  const response = await fetch('/', {cache:'reload'});
  if (!response.ok) throw new Error('No se puede descargar la app');
  const html = await response.clone().text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
  const cache = await caches.open(cacheName);
  await cache.addAll([...assets, '/manifest.webmanifest', '/icon-192.png', '/icon-512.png']);
  await cache.put('/', response);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('finanzas-shell-') && key !== cacheName) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(cacheName)).match('/')));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cached = await (await caches.open(cacheName)).match(url.pathname, {ignoreVary:true});
      return cached || fetch(event.request);
    })());
  }
});
