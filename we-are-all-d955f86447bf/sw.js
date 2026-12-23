/* ALP proof — no offline copies (made by lib/site.js) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('alp-We_Are_All-')).map((k) => caches.delete(k)))).then(() => self.registration.unregister()));
});
