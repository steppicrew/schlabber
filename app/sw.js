// Offline cache. deploy.py replaces __VERSION__ with a hash of all app files.
const VERSION = '__VERSION__';
const CACHE = 'schlabber-' + VERSION;
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/data.js', 'js/store.js', 'js/ui.js', 'js/push.js', 'js/native.js', 'js/config.js', 'js/remind-native.js', 'js/adx.js',
  'manifest.webmanifest', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('schlabber-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./', { cacheName: CACHE }).then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then((r) => r || fetch(req)));
});

/* ---------- reminders: the push carries no data; the text comes from the phone's own snapshot */
function readSnapshot() {
  return new Promise((res) => {
    const r = indexedDB.open('schlabber-sw', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => res(null);
    r.onsuccess = () => {
      try {
        const g = r.result.transaction('kv').objectStore('kv').get('today');
        g.onsuccess = () => { res(g.result || null); r.result.close(); };
        g.onerror = () => res(null);
      } catch { res(null); }
    };
  });
}
const dayKey = (startHour) => {
  const d = new Date(Date.now() - startHour * 3600000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Title and body vary; the title is never just "Schlabber" (iOS already shows the app name).
const TITLES = ['Zeit für einen Schluck 💧', 'Schlabber-Pause! 💦', 'Deine Katze hat Durst 🐱', 'Kurze Trinkpause 🥤'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    const s = await readSnapshot();
    let title = pick(TITLES);
    let body = 'Ein Glas Wasser wäre jetzt super 🐾';
    if (s && s.name) title = `${s.name}, ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
    if (s && s.date === dayKey(s.dayStart || 0)) {
      const left = Math.round(s.goal - s.total);
      if (left > 0) body = s.total > 0 ? `Noch ${left.toLocaleString('de-DE')} ml bis zu deinem Ziel 🐾` : `Heute noch nichts getrunken – ${left.toLocaleString('de-DE')} ml warten 🐾`;
      else body = 'Ziel schon geschafft – ein Schlückchen geht immer 💧';
    }
    await self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'schlabber-erinnerung', renotify: true });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
