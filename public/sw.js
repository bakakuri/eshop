/* E-Shop service worker: app shell cache-first, images cache-first, API GET network-first with offline fallback */
const V = 'eshop-v5'; const SHELL = ['/', '/css/app.css', '/js/core.js', '/js/customer.js', '/js/customer2.js', '/js/blocks.js', '/js/admin.js', '/js/polish.js', '/js/polish2.js', '/js/i18n.js', '/js/main.js', '/manifest.webmanifest', '/icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return; const u = new URL(r.url);
  if (u.pathname.startsWith('/api/')) { if (u.pathname.startsWith('/api/me') || u.pathname.startsWith('/api/session') || u.pathname.startsWith('/api/auth')) return;
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(m => m || new Response(JSON.stringify({ error: 'ოფლაინ რეჟიმი' }), { status: 503, headers: { 'Content-Type': 'application/json' } })))); return; }
  if (u.origin !== location.origin) { // Google Fonts etc.: stale-while-revalidate
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => m))); return; }
  if (r.mode === 'navigate') { e.respondWith(fetch(r).catch(() => caches.match('/'))); return; }
  if (/\.(webp|png|svg)$/.test(u.pathname)) { e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }))); return; }
  e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r)));
});
