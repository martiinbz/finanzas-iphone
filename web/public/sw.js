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
self.addEventListener('push', event => {
  const message=event.data?.json();
  if(!message?.title||!message.body||!/^\d{4}-\d{2}$/.test(message.month))return;
  event.waitUntil(self.registration.showNotification(message.title,{
    body:message.body,tag:(message.invest?'invertir-':'resumen-')+message.month,icon:'/icon-192.png',data:{month:message.month,invest:message.invest===true}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const month=event.notification.data?.month;
  const path=event.notification.data?.invest?'/?aportaciones=1':/^\d{4}-\d{2}$/.test(month)?'/?resumen='+month:'/';
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const client=clients.find(item=>new URL(item.url).origin===self.location.origin);
    if(client){
      const opened=await client.navigate(path).catch(()=>null);
      if(opened)return opened.focus();
    }
    return self.clients.openWindow(path);
  })());
});
