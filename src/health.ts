// Android app only: writes the effective water of every entry to Health Connect as hydration, once
// the user switched it on and allowed it there. Reads only weight and height, when the user asks to
// take them over into the profile (readBody).
//
// Entry changes come from the store's change recording (consumer 'health'); they become operations
// (src/lib/healthOps.ts) in a pending queue kept in localStorage under its own key, so backups of
// schlabber.v1 are unaffected. The queue is written in batches on every change, on start and on
// return to the app, and again a minute after a failure. Every operation is idempotent (record id =
// entry id, version = entry revision), so writing something twice does no harm.
import { create } from 'zustand';
import * as st from './store.ts';
import { plugin } from './native.ts';
import { dropDone, healthOp, mergeOps, nextBatch, parseQueue, type HealthOp, type HealthQueue } from './lib/healthOps.ts';

type SdkState = 'available' | 'update' | 'missing';
/** The part of the native Health plugin (android/…/health/HealthPlugin.kt) the page uses. */
interface HealthPlugin {
  status(): Promise<{ state: SdkState; granted: boolean }>;
  requestPermission(): Promise<{ granted: boolean }>;
  openSettings(): Promise<void>;
  openStore(): Promise<void>;
  readBody(): Promise<{ granted: boolean; weight: number | null; height: number | null }>;
  write(o: { records: { id: string; rev: number; at: number; ml: number }[]; delete: string[] }): Promise<{ written: number; deleted: number }>;
}

const HC = plugin<HealthPlugin>('Health');
const PREFS_KEY = 'schlabber-health';
const QUEUE_KEY = 'schlabber-health-pending';
const BATCH = 500;
const RETRY_MS = 60_000;

interface Prefs {
  /** the user's switch */
  on: boolean;
  /** was on at some point: deletes keep being queued while off, so switching on again removes them too */
  used: boolean;
  /** when a batch was last written (ms), 0 = never */
  last: number;
}

export interface HealthView {
  /** null until the first status check, or outside the Android app */
  sdk: SdkState | null;
  granted: boolean;
  on: boolean;
  last: number;
  pending: number;
  error: '' | 'permission' | 'failed';
  busy: boolean;
}

function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Partial<Prefs>;
    return { on: p.on === true, used: p.used === true || p.on === true, last: typeof p.last === 'number' ? p.last : 0 };
  } catch { return { on: false, used: false, last: 0 }; }
}
function loadQueue(): HealthQueue {
  try { return parseQueue(localStorage.getItem(QUEUE_KEY)); } catch { return {}; }
}

let prefs = loadPrefs();
let queue = loadQueue();
let retry: ReturnType<typeof setTimeout> | null = null;
let flushing = false;

export const useHealth = create<HealthView>()(() => ({
  sdk: null, granted: false, on: prefs.on, last: prefs.last, pending: Object.keys(queue).length, error: '', busy: false,
}));
const view = (patch: Partial<HealthView>): void => useHealth.setState(patch);

function savePrefs(patch: Partial<Prefs>): void {
  prefs = { ...prefs, ...patch };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* private mode */ }
  view({ on: prefs.on, last: prefs.last });
}
function saveQueue(q: HealthQueue): void {
  queue = q;
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch { /* full: kept in memory for this run */ }
  view({ pending: Object.keys(q).length });
}

const facts = (e: st.Entry): { id: string; r: number; t: number; water: number } =>
  ({ id: e.id, r: e.r || 1, t: e.t, water: st.hyd(e.ml, e.pct) });

/** The store saved: queue its entry changes (only deletes while switched off), then write. */
function onData(): void {
  const changes = st.takeChanges('health');
  if (!changes.length || !prefs.used) return;
  const ops = changes.map((c) => healthOp(c.op, facts(c.e))).filter((o) => prefs.on || o.op === 'delete');
  if (ops.length) saveQueue(mergeOps(queue, ops));
  void flush();
}

const errorCode = (e: unknown): string => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '');

/** Writes the queue in batches while the switch is on and the permission is there. */
export async function flush(): Promise<void> {
  if (!HC || !prefs.on || flushing) return;
  if (retry) { clearTimeout(retry); retry = null; }
  flushing = true;
  view({ busy: true });
  try {
    for (;;) {
      const batch = nextBatch(queue, BATCH);
      if (!batch.ops.length) break;
      await HC.write({ records: batch.records, delete: batch.delete });
      saveQueue(dropDone(queue, batch.ops));
      savePrefs({ last: Date.now() });
      view({ error: '' });
    }
  } catch (e) {
    if (errorCode(e) === 'permission') view({ granted: false, error: 'permission' });
    else {
      view({ error: 'failed' });
      retry = setTimeout(() => { void flush(); }, RETRY_MS);
    }
  } finally {
    flushing = false;
    view({ busy: false });
  }
}

/** Asks Health Connect whether it is there and Schlabber may write; writes what waits if so. */
export async function refresh(): Promise<void> {
  if (!HC) return;
  try {
    const s = await HC.status();
    view({ sdk: s.state, granted: s.granted, ...(s.granted && useHealth.getState().error === 'permission' ? { error: '' } : {}) });
    if (s.granted) await flush();
  } catch (e) { console.warn('Health Connect status failed', e); }
}

/** Every entry as an operation: the first write after switching on (and again after a pause). */
export function backfillOps(entries: st.Entry[]): HealthOp[] {
  return entries.map((e) => healthOp('upsert', facts(e)));
}

/** The switch turned on: asks for the permission if needed, then writes everything there is. */
export async function enable(): Promise<boolean> {
  if (!HC) return false;
  const s = await HC.status();
  view({ sdk: s.state, granted: s.granted });
  if (s.state !== 'available') return false;
  let granted = s.granted;
  if (!granted) granted = (await HC.requestPermission()).granted;
  view({ granted, error: granted ? '' : 'permission' });
  if (!granted) return false;
  savePrefs({ on: true, used: true });
  saveQueue(mergeOps(queue, backfillOps(st.state().entries)));
  await flush();
  return true;
}

/** The switch turned off: nothing more is written. What is in Health Connect stays there. */
export function disable(): void {
  if (retry) { clearTimeout(retry); retry = null; }
  savePrefs({ on: false });
  view({ error: '' });
}

export const openSettings = (): Promise<void> => HC?.openSettings() ?? Promise.resolve();
export const openStore = (): Promise<void> => HC?.openStore() ?? Promise.resolve();
export const supported = (): boolean => !!HC;

/** Health Connect is installed and usable (Android app only). */
export async function available(): Promise<boolean> {
  if (!HC) return false;
  try { return (await HC.status()).state === 'available'; } catch { return false; }
}

/** The latest weight (kg) and height (cm) from Health Connect, rounded; asks for the read permission
 *  first. null when nothing could be read (not allowed, or no values there). */
export async function readBody(): Promise<{ weight: number | null; height: number | null } | null> {
  if (!HC) return null;
  try {
    const r = await HC.readBody();
    if (!r.granted) return null;
    const round = (v: number | null): number | null => (typeof v === 'number' && v > 0 ? Math.round(v) : null);
    return { weight: round(r.weight), height: round(r.height) };
  } catch { return null; }
}

/** Called once at start in the Android app. */
export function startHealth(): void {
  if (!HC) return;
  st.recordChanges('health');
  st.onChange(onData);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void refresh(); });
  void refresh();
}
