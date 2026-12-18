/* ALP web reader — offline reading. Pages: network first, cached copy when offline. Assets: cache first. */
const CACHE = 'alp-We_Are_All-8e85156ed2';
const PRECACHE = ["./","index.html","search.html","404.html","about-the-authors.html","foreword.html","chapter-1.html","chapter-2.html","chapter-3.html","chapter-4.html","chapter-5.html","chapter-6.html","references.html","assets/site.css","assets/alp-web.js","assets/refs.js","assets/search-index.js","assets/icon.svg","cover-480.jpg","assets/book.css","fonts/dm-serif-display-400-italic-latin.woff2","fonts/dm-serif-display-400-normal-latin.woff2","fonts/literata-400-italic-latin.woff2","fonts/literata-400-normal-latin.woff2","fonts/source-sans-3-400-italic-latin.woff2","fonts/source-sans-3-400-normal-latin.woff2","fonts/literata-600-normal-latin-logo.woff2"];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('alp-We_Are_All-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  if (/\/downloads\//.test(r.url)) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => { const c = res.clone(); caches.open(CACHE).then((x) => x.put(r, c)); return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then((m) => m || caches.match('404.html'))));
    return;
  }
  e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(r, c)); } return res; })));
});
