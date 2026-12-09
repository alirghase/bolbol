/* Bolbol used to live at /bolbol/lab/. This replaces its old service worker: it deletes
   the old offline copy, unregisters itself and reloads open windows, which then land on
   the redirect to /bolbol/. Your Bolbol data (IndexedDB) is per site, so it is kept. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.includes('/bolbol/lab/')) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});
