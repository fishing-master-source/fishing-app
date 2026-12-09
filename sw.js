importScripts('core.js');
const C = 'tuo-v6';
const SHELL = ['./', 'index.html', 'core.js', 'data.json', 'bathy.bin', 'bathy.json', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'leaflet.js', 'leaflet.css'];

self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== 'cfg').map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(r => {
    const net = fetch(e.request).then(res => { if (res.ok) caches.open(C).then(c => c.put(e.request, res.clone())); return res; }).catch(() => r);
    return r || net;
  }));
});

// 背景檢查（只有支援 periodic sync 的瀏覽器，例如安裝到主畫面的 Android Chrome）
async function check() {
  const c = await caches.open('cfg'); const r = await c.match('cfg.json'); if (!r) return;
  const cfg = await r.json(); if (!cfg.notify || cfg.lat == null) return;
  const p = CORE.dest(cfg.lat, cfg.lon, cfg.brg || 90, 15000);
  const j = await (await fetch(CORE.marineURL([p]))).json();
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const days = CORE.daily(j.hourly).filter(d => d.date >= today).slice(0, 3);
  const good = days.find(d => d.score >= 5 && !(cfg.notified || []).includes(d.date));
  if (!good) return;
  cfg.notified = [...(cfg.notified || []), good.date].slice(-20);
  await c.put('cfg.json', new Response(JSON.stringify(cfg)));
  await self.registration.showNotification('土魠出魚指數：好', {
    body: `${good.date.slice(5)} ${cfg.name || ''}｜水溫 ${good.sst?.toFixed(1)}°C・北向流 ${good.n?.toFixed(2)} 節`,
    icon: 'icon-192.png', tag: 'tuo-' + good.date
  });
}
self.addEventListener('periodicsync', e => { if (e.tag === 'tuo-check') e.waitUntil(check()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./#idx')));
});
