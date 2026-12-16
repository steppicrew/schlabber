// Service worker: offline cache and reminder notifications. Built by vite-plugin-pwa (injectManifest),
// which fills self.__WB_MANIFEST with every built file and its revision. Not used in the Android app.
import { CATALOGUES, FALLBACK } from './i18n/catalogues.ts';
import { LANG_LIST, type Lang } from './i18n/langs.ts';
import { lookup } from './i18n/types.ts';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

const MANIFEST = self.__WB_MANIFEST;
const FILES = ['./', ...MANIFEST.map((e) => (typeof e === 'string' ? e : e.url))];

/** A short hash of the build's file list and revisions: a new build gets a new cache. */
function hash(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0').slice(0, 4);
}
const CACHE = 'schlabber-' + hash(JSON.stringify(MANIFEST));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('schlabber-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'skip') void self.skipWaiting(); });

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

/* ---------- reminders: the push carries no data; the text comes from the phone's own snapshot (push.ts) */
interface Snapshot { date: string; total: number; goal: number; name: string; dayStart: number; lang?: string }
function readSnapshot(): Promise<Snapshot | null> {
  return new Promise((res) => {
    const r = indexedDB.open('schlabber-sw', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => res(null);
    r.onsuccess = () => {
      try {
        const g = r.result.transaction('kv').objectStore('kv').get('today');
        g.onsuccess = () => { res((g.result as Snapshot | undefined) || null); r.result.close(); };
        g.onerror = () => res(null);
      } catch { res(null); }
    };
  });
}
const dayKey = (startHour: number): string => {
  const d = new Date(Date.now() - startHour * 3600000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Title and body vary; the title is never just "Schlabber" (iOS already shows the app name).
// Same texts as the app (remind.*), in the language the app last wrote into the snapshot.
const TITLES = ['remind.title1', 'remind.title2', 'remind.title3', 'remind.title4'];

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    const s = await readSnapshot();
    const lang: Lang = LANG_LIST.find((l) => l.code === s?.lang)?.code ?? 'de';   // snapshots from before the language setting were German
    const tag = LANG_LIST.find((l) => l.code === lang)?.tag ?? 'de-DE';
    const tx = (key: string, vars = {}): string => lookup(CATALOGUES[lang], FALLBACK, key, vars, tag);
    let title = tx(TITLES[Math.floor(Math.random() * TITLES.length)]!);
    let body = tx('remind.generic');
    if (s && s.name) title = title.startsWith('Schlabber') ? `${s.name}, ${title}` : `${s.name}, ${title.charAt(0).toLowerCase()}${title.slice(1)}`;
    if (s && s.date === dayKey(s.dayStart || 0)) {
      const left = Math.round(s.goal - s.total);
      const ml = left.toLocaleString(tag);
      if (left > 0) body = tx(s.total > 0 ? 'remind.left' : 'remind.nothing', { ml });
      else body = tx('remind.done');
    }
    await self.registration.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'schlabber-erinnerung', renotify: true } as NotificationOptions);
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
