// The Ekklesia Dominion — offline support and background news
const C = 'ekd-v4', IMG = 'ekd-img-v1', META = 'ekd-meta';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ekd-') && x !== C && x !== IMG && x !== META).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  // church photos: keep a copy so the app still looks good offline
  if (u.hostname === 'lh3.googleusercontent.com') {
    e.respondWith(caches.open(IMG).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (u.origin !== location.origin || /\.pack$/.test(u.pathname)) return;   // voice files look after themselves
  // the app itself: newest version when online, saved copy when offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
// the page tells us where the church API is, so we can look for news in the background
const meta = async (k, v) => { const c = await caches.open(META); if (v === undefined) { const r = await c.match('/__' + k); return r ? r.json() : null; } await c.put('/__' + k, new Response(JSON.stringify(v))); };
self.addEventListener('message', e => { if (e.data && e.data.api) e.waitUntil(meta('cfg', e.data)); });
async function checkNews() {
  const cfg = await meta('cfg'); if (!cfg || !cfg.api) return;
  const r = await fetch(cfg.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'info' }) });
  const j = await r.json(); if (!j.ok) return; const d = j.data, items = [];
  (d.announcements || []).forEach(a => items.push({ k: 'a' + a.id, t: '📢 ' + a.title, go: 'mHome' }));
  (d.recordings || []).slice(0, 5).forEach(x => items.push({ k: 'r' + x.id, t: '🎙️ New recording: ' + x.title, go: 'mMedia' }));
  (d.media || []).slice(0, 5).forEach(x => items.push({ k: 'm' + x.id, t: '▶️ New video: ' + x.title, go: 'mMedia' }));
  (d.programmes || []).forEach(p => items.push({ k: 'p' + p.id, t: '🎟️ Register now: ' + p.title, go: 'mProg' }));
  const seen = (await meta('seen')) || null;
  if (seen) for (const i of items.filter(i => !seen.includes(i.k)).slice(0, 3)) await self.registration.showNotification((d.profile && d.profile.name) || cfg.name || 'Church', { body: i.t, icon: 'icon-192.png', badge: 'icon-192.png', tag: i.k, data: { go: i.go } });
  await meta('seen', items.map(i => i.k).concat(seen || []).slice(0, 400));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'ekd-news') e.waitUntil(checkNews().catch(() => {})); });
self.addEventListener('notificationclick', e => {
  e.notification.close(); const go = e.notification.data && e.notification.data.go;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs[0]; if (c) { c.focus(); c.postMessage({ go }); } else self.clients.openWindow('./' + (go ? '?go=' + (go === 'mMedia' ? 'sermons' : '') : '')); }));
});
