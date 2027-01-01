/* Vitafolio: permite abrir la app sin internet. La pantalla principal se busca primero en la red
   (para tener siempre la última versión); los archivos con nombre único y las listas (CIE-10,
   medicamentos) se guardan en el equipo. Nunca guarda datos de pacientes ni llamadas a Google. */
const CACHE = 'vitafolio-v3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.cache === 'no-store') return; // no-store: la app mira si hay una versión nueva
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // Nombre e ícono de la app instalada: siempre desde la red, para que el celular vea los cambios.
  if (url.pathname === '/manifest.webmanifest') {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; }).catch(() => caches.match(req)));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put('/', c)); return r; }).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; });
    // Archivos con nombre único (assets/…): si están guardados no cambian. El resto se actualiza en segundo plano.
    if (hit) { if (!url.pathname.startsWith('/assets/')) net.catch(() => undefined); return hit; }
    return net;
  }));
});
