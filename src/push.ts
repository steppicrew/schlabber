// Reminders via Web Push (in the Android app: local notifications, see remind-native.ts). The server
// only learns: push address, time zone, reminder window and whether today's goal is reached. Amounts
// and names stay on the phone: the service worker reads them from IndexedDB (snapshot below) and
// writes the notification text itself.
import * as st from './store.ts';
import { isNative } from './native.ts';
import { locale, t as tr } from './i18n/index.ts';
import * as local from './remind-native.ts';

export type PushState = 'ok' | 'denied' | 'needs-homescreen' | 'unsupported';

const supported = (): boolean => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const standalone = (): boolean => (navigator as Navigator & { standalone?: boolean }).standalone === true
  || window.matchMedia('(display-mode: standalone)').matches;

export function pushState(): PushState {
  if (isNative()) return local.pushState();
  if (!supported()) return /iPhone|iPad/.test(navigator.userAgent) && !standalone() ? 'needs-homescreen' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

interface ApiBody { action: string; [k: string]: unknown }
async function api(body: ApiBody): Promise<Record<string, unknown>> {
  const r = await fetch('api/push', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    if (r.status === 429) throw new Error(tr('errors.tooMany'));
    const detail = [data.error, data.status, data.reason].filter(Boolean).join(' ');
    throw new Error(tr('errors.server', { detail: `${body.action}: ${detail || r.status}` }));
  }
  return data;
}
const b64uToBytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const swReady = (): Promise<ServiceWorkerRegistration> => Promise.race([navigator.serviceWorker.ready,
  new Promise<never>((_, rej) => setTimeout(() => rej(new Error(tr('errors.notReady'))), 8000))]);

export async function enable(): Promise<void> {
  if (isNative()) return local.enable();
  if (pushState() !== 'ok') throw new Error(tr('errors.noNotif'));
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(tr('errors.notAllowed'));
  const reg = await swReady();
  const { key } = (await fetch('api/push', { cache: 'no-store', credentials: 'same-origin' }).then((r) => r.json())) as { key?: string };
  if (!key) throw new Error(tr('errors.noServer'));
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
  const p = st.state().settings.push;
  st.setPush({ on: true, id: p.id || st.newDeviceId(), sent: '' });
  await sync(true);
}

export async function disable(): Promise<void> {
  if (isNative()) return local.disable();
  const p = st.state().settings.push;
  st.setPush({ on: false, sent: '' });
  try { const sub = await (await swReady()).pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch { /* already gone */ }
  if (p.id) await api({ action: 'delete', id: p.id }).catch(() => {});
}

export const sendTest = async (): Promise<void> => {
  if (isNative()) return local.sendTest();
  await api({ action: 'test', id: st.state().settings.push.id });
};

/** Android app: whether battery saving may hold the reminders back, and Schlabber's app settings. */
export const power = local.power;
export const openAppSettings = local.openAppSettings;

let busy = false;
/** Tells the server the current window and whether today's goal is reached (only when something changed). */
export async function sync(force = false): Promise<void> {
  if (isNative()) return local.sync(force);
  const p = st.state().settings.push;
  if (!p.on || !supported() || busy) return;
  const t = st.today();
  const pause = st.reached(t) ? t : null;
  const sig = `${pause || '-'}|${t}|${p.from}|${p.to}|${p.every}`;
  if (!force && p.sent === sig) return;
  busy = true;
  try {
    const sub = await (await swReady()).pushManager.getSubscription();
    if (!sub) { st.setPush({ on: false, sent: '' }); return; }
    await api({ action: 'save', id: p.id, endpoint: sub.endpoint, tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      from: p.from, to: p.to, every: p.every, pause });
    st.setPush({ sent: sig });
  } finally { busy = false; }
}

/* ---------- local snapshot for the service worker (never leaves the phone); read in sw.ts */
export interface Snapshot { date: string; total: number; goal: number; name: string; dayStart: number; lang: string }
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('schlabber-sw', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
let last = '';
export async function snapshot(): Promise<void> {
  if (isNative()) return local.snapshot();
  const s = st.state();
  if (!s.settings.push.on) return;
  const t = st.today();
  const snap: Snapshot = { date: t, total: st.totalOn(t), goal: st.goalOn(t), name: s.profile?.name || '', dayStart: s.settings.dayStart, lang: locale() };
  const json = JSON.stringify(snap);
  if (json === last) return;
  try {
    const db = await idb();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(snap, 'today');
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
    last = json;
  } catch { /* private mode: notification falls back to a generic text */ }
}
