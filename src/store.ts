// State, persistence, validation and all calculations. Data never leaves the device.
//
// The data lives in one plain object, saved as JSON under localStorage "schlabber.v1" (the format the
// app has always used, so old data and backups keep working). Changes go through the functions here,
// which mutate it and call save(); save() writes it and bumps `rev` in the Zustand store, which is
// what re-renders the UI. Zustand's persist middleware is deliberately not used: it would wrap the
// data in its own format.
import { create } from 'zustand';
import { ANIMALS, CATEGORIES, DEFAULT_QUICK, DRINKS, OLD_DEFAULT_PCT, SHAPES, safeColor, type DrinkDef, type MilkId, type Shape } from './data.ts';
import { isLang, setLang, t, type LangPref } from './i18n/index.ts';

const KEY = 'schlabber.v1';
export const MAX_IMPORT = 2 * 1024 * 1024;
const MAX_ENTRIES = 50000;
const MAX_GONE = 5000;
/** An Android package name (apps to send to, apps never to suggest). */
const PACKAGE = /^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/;
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/* ------------------------------------------------------------------ types */
export type Sex = 'w' | 'm' | 'd';
/**
 * born: year of birth; bornMonth: 1–12, 0 = not given (counted as July, mid-year). age is the age today,
 * kept up to date on every save so older app versions and their backups can still read it.
 */
export interface Profile { name: string; sex: Sex; born: number; bornMonth: number; age: number; height: number; weight: number; activity: number }
export interface Goal { from: string; ml: number }
/** Where a received entry came from: app package, stream, the sender's id and sub, count, explicit volume. */
export interface Src { a: string; s: string; i: string; u?: string; v?: number; ml?: number }
export interface Entry {
  id: string; day: string; d: string;
  /** the drink's name when saved (shown if the drink is gone) */
  n: string;
  t: number; ml: number; pct: number; opt?: MilkId; src?: Src;
  /** revision, raised on every change and on delete (ADX) */
  r: number;
}
export interface CustomDrink { id: string; name: string; cat: string; shape: Shape; color: string; pct: number; ml: number; abv?: number }
export interface DrinkEdit { pct?: number; ml?: number }
/** What was chosen for a drink last time; at = when it was last added from this app (ms), for the drink bar. */
export interface LastChoice { ml: number; opt?: MilkId; at?: number }
export interface AdxMapping { d: string; ml: number }
export interface PushSettings { on: boolean; id: string; from: number; to: number; every: number; sent: string }
export interface Settings {
  dayStart: number; sound: boolean;
  /** '' follows the system language */
  lang: LangPref;
  lastBackup: number; dismissed: Record<string, string>; push: PushSettings;
  /** when the profile was last saved or confirmed (ms): a year later the home screen asks again */
  profileChecked: number;
  /** apps (package names) the home screen must never again suggest connecting */
  adxNever: string[];
}
export interface Data {
  v: number;
  profile: Profile | null;
  goals: Goal[];
  entries: Entry[];
  /** last: what was chosen the last time a drink was saved here, offered again next time */
  drinks: { quick: string[]; edits: Record<string, DrinkEdit>; custom: CustomDrink[]; last: Record<string, LastChoice> };
  animals: { unlocked: string[]; active: string; granted: number };
  /**
   * Android app only: drinks from other apps (ADX). map: "<app>|<stream>|<sub>" → { d, ml };
   * gone: "<app>|<stream>|<id>" of received entries deleted here, so the sender can't bring them back.
   */
  adx: { map: Record<string, AdxMapping>; gone: string[] };
  settings: Settings;
}
/** A drink as the app shows it: built-in (with the user's edits) or the user's own. */
export type Drink = (DrinkDef & { builtin: true; edited: boolean; custom?: undefined })
  | (CustomDrink & { custom: true; builtin?: undefined; edited?: undefined; milk?: undefined; water?: undefined; src?: undefined; note?: undefined; x?: undefined });

/* ------------------------------------------------------------------ dates */
const pad = (n: number): string => String(n).padStart(2, '0');
export const keyOf = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (k: string): Date => { const [y, m, d] = k.split('-').map(Number) as [number, number, number]; return new Date(y, m - 1, d, 12); };
export const addDays = (k: string, n: number): string => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const isKey = (k: unknown): k is string => typeof k === 'string' && /^(20\d\d)-\d{2}-\d{2}$/.test(k) && keyOf(parseKey(k)) === k;
/** Monday-based weekday 0..6 */
export const weekday = (k: string): number => (parseKey(k).getDay() + 6) % 7;
export const mondayOf = (k: string): string => addDays(k, -weekday(k));

/* ------------------------------------------------------------------ state */
const DATA_VERSION = 2;   // 2 = drink values based on water content (Nov 2026)
const PUSH_EVERY = [60, 90, 120, 180];
const freshPush = (): PushSettings => ({ on: false, id: '', from: 9, to: 21, every: 120, sent: '' });

function fresh(): Data {
  return {
    v: DATA_VERSION,
    profile: null,
    goals: [],
    entries: [],
    drinks: { quick: [...DEFAULT_QUICK], edits: {}, custom: [], last: {} },
    animals: { unlocked: ['katze'], active: 'katze', granted: 0 },
    adx: { map: {}, gone: [] },
    settings: { dayStart: 0, sound: true, lang: '', lastBackup: 0, dismissed: {}, push: freshPush(), profileChecked: 0, adxNever: [] },
  };
}

/** How the UI shows the latest change: 'animate' (count up, water rises) or 'quiet' (jump). */
export type ChangeFx = 'animate' | 'quiet';
interface DataStore {
  data: Data;
  /** bumped on every save */
  rev: number;
  fx: ChangeFx;
  saveFailed: boolean;
}
export const useData = create<DataStore>()(() => ({ data: fresh(), rev: 0, fx: 'animate', saveFailed: false }));

let S: Data = useData.getState().data;
export const state = (): Data => S;
const listeners = new Set<() => void>();
/** Called after every save (reminders, ADX outbox). */
export const onChange = (fn: () => void): void => { listeners.add(fn); };

export function load(): Data {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { /* private mode */ }
  try { S = raw ? sanitize(safeParse(raw)) : fresh(); } catch { S = fresh(); }
  if (S.v < DATA_VERSION) { migrateEntries(S); S.v = DATA_VERSION; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* ignore */ } }
  setLang(S.settings.lang);
  try { void navigator.storage?.persist?.(); } catch { /* optional */ }
  memo = null;
  useData.setState((st) => ({ data: S, rev: st.rev + 1, fx: 'quiet' }));
  return S;
}

export function save(fx: ChangeFx = 'animate'): void {
  let saveFailed = false;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { saveFailed = true; }
  memo = null;
  useData.setState((st) => ({ data: S, rev: st.rev + 1, fx, saveFailed }));
  listeners.forEach((fn) => fn());
}
export const saveProblem = (): boolean => useData.getState().saveFailed;

/** Deletes everything except the language choice. */
export function resetAll(): void { const lang = S.settings.lang; S = fresh(); S.settings.lang = lang; save(); }

/* ------------------------------------------------------------------ validation */
type Obj = Record<string, unknown>;
/** JSON.parse that drops prototype-polluting keys. */
export function safeParse(text: string): unknown {
  return JSON.parse(text, (k, v: unknown) => (BAD_KEYS.has(k) ? undefined : v));
}
const num = (v: unknown, min: number, max: number, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const int = (v: unknown, min: number, max: number, def: number): number => Math.round(num(v, min, max, def));
// eslint-disable-next-line no-control-regex
const str = (v: unknown, max: number, def = ''): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : def);
const idOk = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);
const plain = (o: unknown): o is Obj => o !== null && typeof o === 'object' && !Array.isArray(o);
const milk = (v: unknown): MilkId | undefined => (v === 'kuh' || v === 'hafer' || v === 'soja' ? v : undefined);

/** Build a clean state from untrusted input: only known fields, clamped numbers. Throws if hopeless. */
export function sanitize(input: unknown): Data {
  if (!plain(input)) throw new Error(t('errors.format'));
  const out = fresh();
  out.v = input.v === DATA_VERSION ? DATA_VERSION : 1;
  const p = input.profile;
  if (plain(p)) {
    // Before the year of birth there was only the age: its year is estimated (age today, mid-year).
    const year = new Date().getFullYear();
    const born = int(p.born, year - 110, year - 10, year - int(p.age, 10, 110, 28));
    const bornMonth = int(p.bornMonth, 0, 12, 0);
    out.profile = {
      name: str(p.name, 30),
      sex: p.sex === 'w' || p.sex === 'm' || p.sex === 'd' ? p.sex : 'w',
      born, bornMonth,
      age: ageOn({ born, bornMonth }, keyOf(new Date())),
      height: int(p.height, 100, 230, 170),
      weight: int(p.weight, 30, 250, 65),
      activity: int(p.activity, 0, 2, 1),
    };
  }
  if (Array.isArray(input.goals)) {
    const seen = new Map<string, number>();
    for (const g of input.goals.slice(0, 2000) as unknown[]) {
      if (plain(g) && isKey(g.from)) seen.set(g.from, int(g.ml, 500, 6000, 2000));
    }
    out.goals = [...seen].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([from, ml]) => ({ from, ml }));
  }
  const d = input.drinks;
  if (plain(d)) {
    if (Array.isArray(d.custom)) {
      for (const c of d.custom.slice(0, 200) as unknown[]) {
        if (!plain(c) || !idOk(c.id) || !c.id.startsWith('eigen-')) continue;
        const id = c.id;
        if (out.drinks.custom.some((x) => x.id === id)) continue;
        const name = str(c.name, 30);
        if (!name) continue;
        out.drinks.custom.push({
          id, name,
          cat: CATEGORIES.some((k) => k.id === c.cat) ? (c.cat as string) : 'andere',
          shape: (SHAPES as unknown[]).includes(c.shape) ? (c.shape as Shape) : 'glass',
          color: safeColor(c.color),
          pct: int(c.pct, -400, 200, 100),
          ml: int(c.ml, 10, 2000, 250),
          abv: c.abv == null ? undefined : num(c.abv, 0, 80, 0),
        });
      }
    }
    if (plain(d.edits)) {
      for (const [id, e] of Object.entries(d.edits)) {
        if (!DRINKS.some((x) => x.id === id) || !plain(e)) continue;
        const clean: DrinkEdit = {};
        if (typeof e.pct === 'number') clean.pct = int(e.pct, -400, 200, 100);
        if (typeof e.ml === 'number') clean.ml = int(e.ml, 10, 2000, 250);
        if (Object.keys(clean).length) out.drinks.edits[id] = clean;
      }
    }
    const known = (id: string): boolean => DRINKS.some((x) => x.id === id) || out.drinks.custom.some((x) => x.id === id);
    if (plain(d.last)) {
      for (const [id, l] of Object.entries(d.last).slice(0, 300)) {
        if (!idOk(id) || !known(id) || !plain(l)) continue;
        out.drinks.last[id] = { ml: int(l.ml, 10, 3000, 250), opt: milk(l.opt), at: typeof l.at === 'number' && l.at > 0 ? l.at : undefined };
      }
    }
    if (Array.isArray(d.quick)) {
      out.drinks.quick = [...new Set((d.quick as unknown[]).filter((id): id is string => idOk(id) && known(id)))].slice(0, 30);
    }
  }
  if (Array.isArray(input.entries)) {
    const ids = new Set<string>();
    for (const e of input.entries.slice(0, MAX_ENTRIES) as unknown[]) {
      if (!plain(e) || !isKey(e.day) || !idOk(e.d) || typeof e.id !== 'string') continue;
      const id = str(e.id, 40);
      if (!/^[a-z0-9]{6,40}$/.test(id) || ids.has(id)) continue;
      ids.add(id);
      out.entries.push({
        id, day: e.day, d: e.d,
        n: str(e.n, 30) || t('common.drink'),
        t: int(e.t, 0, 4102444800000, parseKey(e.day).getTime()),
        ml: int(e.ml, 1, 3000, 250),
        pct: int(e.pct, -400, 200, 100),
        opt: milk(e.opt),
        src: cleanSrc(e.src),
        r: int(e.r, 1, 1e9, 1),
      });
    }
  }
  const x = input.adx;
  if (plain(x)) {
    if (plain(x.map)) {
      for (const [k, m] of Object.entries(x.map).slice(0, 2000)) {
        if (k.length > 300 || !plain(m) || !idOk(m.d)) continue;
        out.adx.map[k] = { d: m.d, ml: int(m.ml, 10, 2000, 250) };
      }
    }
    if (Array.isArray(x.gone)) out.adx.gone = (x.gone as unknown[]).filter((k): k is string => typeof k === 'string' && k.length <= 300).slice(-MAX_GONE);
  }
  const a = input.animals;
  if (plain(a)) {
    const valid = (id: unknown): id is string => ANIMALS.some((y) => y.id === id);
    const unlocked = Array.isArray(a.unlocked) ? (a.unlocked as unknown[]).filter(valid) : [];
    out.animals.unlocked = [...new Set(['katze', ...unlocked])];
    out.animals.active = valid(a.active) && out.animals.unlocked.includes(a.active) ? a.active : 'katze';
    out.animals.granted = int(a.granted, 0, 10000, 0);
  }
  const s = input.settings;
  if (plain(s)) {
    out.settings.dayStart = int(s.dayStart, 0, 5, 0);
    out.settings.sound = s.sound !== false;
    out.settings.lang = isLang(s.lang) ? s.lang : '';
    out.settings.lastBackup = int(s.lastBackup, 0, 4102444800000, 0);
    if (plain(s.dismissed)) {
      for (const [k, v] of Object.entries(s.dismissed).slice(0, 50)) {
        if (/^[a-z]{1,20}$/.test(k) && typeof v === 'string' && v.length <= 20) out.settings.dismissed[k] = v;
      }
    }
    if (plain(s.push)) out.settings.push = cleanPush(s.push);
    out.settings.profileChecked = int(s.profileChecked, 0, 4102444800000, 0);
    if (Array.isArray(s.adxNever)) out.settings.adxNever = [...new Set((s.adxNever as unknown[]).filter((x): x is string => typeof x === 'string' && PACKAGE.test(x)))].slice(0, 50);
  }
  // data from before the check: the profile counts as checked when the first drink was entered
  if (out.profile && !out.settings.profileChecked) out.settings.profileChecked = out.entries.reduce((m, e) => Math.min(m, e.t), Date.now());
  return out;
}

function cleanPush(p: Obj): PushSettings {
  const id = typeof p.id === 'string' && /^[0-9a-f]{32}$/.test(p.id) ? p.id : '';
  return {
    on: p.on === true && !!id, id,
    from: int(p.from, 5, 14, 9), to: int(p.to, 15, 23, 21),
    every: typeof p.every === 'number' && PUSH_EVERY.includes(p.every) ? p.every : 120,
    sent: typeof p.sent === 'string' ? p.sent.slice(0, 60) : '',
  };
}
export function setPush(patch: Partial<PushSettings>): void { S.settings.push = cleanPush({ ...S.settings.push, ...patch }); save(); }
const hex = (n: number): string => { const b = new Uint8Array(n); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };
export const newDeviceId = (): string => hex(16);

/** Entries saved with an old default value get the new water-based value (own edits stay untouched). */
function migrateEntries(data: Data): void {
  for (const e of data.entries) {
    const base = DRINKS.find((x) => x.id === e.d);
    if (base && !data.drinks.edits[e.d] && OLD_DEFAULT_PCT[e.d] === e.pct) e.pct = base.pct;
  }
}

/** What was switched on on the phone a backup came from. Permissions themselves can't travel, but a
 *  restore can offer to switch these on again (and so ask for the permissions anew). */
export interface BackupPhone {
  /** reminders were on, with these hours */
  reminders: { from: number; to: number; every: number } | null;
  /** drinks were written to Health Connect */
  health: boolean;
  /** apps the drinks were sent to (package names) */
  send: string[];
}
function cleanPhone(x: unknown): BackupPhone | null {
  if (!plain(x)) return null;
  const r = plain(x.reminders) ? { from: int(x.reminders.from, 5, 14, 9), to: int(x.reminders.to, 15, 23, 21), every: int(x.reminders.every, 60, 180, 120) } : null;
  const send = Array.isArray(x.send) ? [...new Set((x.send as unknown[]).filter((p): p is string => typeof p === 'string' && PACKAGE.test(p)))].slice(0, 20) : [];
  return { reminders: r, health: x.health === true, send };
}

export interface RestoreResult {
  /** entries that were new */
  added: number;
  /** profile, favourites and settings were taken over (the app had no entries yet) */
  whole: boolean;
  /** what was switched on on the old phone, to offer again */
  phone: BackupPhone | null;
}

/** Merge a validated backup into the current state. Nothing already here is lost. Into an app without
 *  entries (a new phone) it also brings the profile, favourites and settings. */
export function importBackup(text: unknown): RestoreResult {
  if (typeof text !== 'string' || text.length > MAX_IMPORT) throw new Error(t('errors.tooBig'));
  let obj: unknown;
  try { obj = safeParse(text.trim()); } catch { throw new Error(t('errors.invalid')); }
  if (!plain(obj) || obj.app !== 'schlabber' || !plain(obj.data)) throw new Error(t('errors.invalid'));
  const b = sanitize(obj.data);
  if (b.v < DATA_VERSION) migrateEntries(b);
  const before = S.entries.length;
  const whole = before === 0;
  const ids = new Set(S.entries.map((e) => e.id));
  for (const e of b.entries) if (!ids.has(e.id)) S.entries.push(e);
  if (b.profile && (whole || !S.profile)) S.profile = b.profile;
  const goals = new Map(b.goals.map((g) => [g.from, g.ml]));
  if (!whole) for (const g of S.goals) goals.set(g.from, g.ml);
  S.goals = [...goals].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([from, ml]) => ({ from, ml }));
  for (const c of b.drinks.custom) if (!S.drinks.custom.some((x) => x.id === c.id)) S.drinks.custom.push(c);
  for (const [id, e] of Object.entries(b.drinks.edits)) if (!S.drinks.edits[id]) S.drinks.edits[id] = e;
  for (const [k, m] of Object.entries(b.adx.map)) if (!S.adx.map[k]) S.adx.map[k] = m;
  S.adx.gone = [...new Set([...S.adx.gone, ...b.adx.gone])].slice(-MAX_GONE);
  S.animals.unlocked = [...new Set([...S.animals.unlocked, ...b.animals.unlocked])];
  S.animals.granted = Math.max(S.animals.granted, b.animals.granted);
  if (b.animals.unlocked.includes(b.animals.active) && whole) S.animals.active = b.animals.active;
  if (whole) {
    // a new phone: favourites, last amounts and settings come along; the reminders stay off until
    // switched on again here (which asks for the permission), with the old hours ready
    S.drinks.quick = b.drinks.quick;
    S.drinks.last = { ...b.drinks.last, ...S.drinks.last };
    const push = S.settings.push;
    S.settings = { ...b.settings, push, lastBackup: S.settings.lastBackup };
    setLang(S.settings.lang);
  }
  const phone = cleanPhone(obj.phone);
  if (whole && phone?.reminders) S.settings.push = cleanPush({ ...S.settings.push, ...phone.reminders, on: false });
  S.entries.sort((x, y) => x.t - y.t);
  save();
  return { added: S.entries.length - before, whole, phone };
}

/** The backup as JSON text. phone: what is switched on here, so a restore elsewhere can offer it again. */
export function exportBackup(phone: BackupPhone | null = null): string {
  S.settings.lastBackup = Date.now();
  save();
  const data = { ...S, settings: { ...S.settings, push: undefined } };   // reminder sign-up is per phone
  return JSON.stringify({ app: 'schlabber', v: 1, exported: new Date().toISOString(), data, ...(phone && { phone }) });
}

/* ------------------------------------------------------------------ changes for other apps (ADX, Health Connect) */
// Every change of an entry, in order, for the consumers that pass them on: src/adx.ts (other apps)
// and src/health.ts (Health Connect). `r` is the entry's revision: raised on every change and on
// delete, so receivers keep only the newest. Housekeeping (reset, backup import, migrations) sends
// nothing. Each consumer has its own queue, so one taking its changes never hides them from another.
export interface Change { op: 'upsert' | 'delete'; e: Entry }
const changeQueues = new Map<string, Change[]>();
/** Starts collecting changes for a consumer. Only the Android app has any; in a browser nothing would take them. */
export const recordChanges = (consumer: string): void => { if (!changeQueues.has(consumer)) changeQueues.set(consumer, []); };
/** The consumer's changes since its last take, oldest first. */
export const takeChanges = (consumer: string): Change[] => changeQueues.get(consumer)?.splice(0) ?? [];
const changed = (op: Change['op'], e: Entry): void => { changeQueues.forEach((q) => q.push({ op, e: { ...e } })); };
const bump = (e: Entry): void => { e.r = (e.r || 1) + 1; };

/* ------------------------------------------------------------------ drinks from other apps (ADX) */
const adxText = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);
function cleanSrc(v: unknown): Src | undefined {
  if (!plain(v)) return undefined;
  const a = adxText(v.a, 200), s = adxText(v.s, 64), i = adxText(v.i, 128);
  if (!a || !s || !i) return undefined;
  const out: Src = { a, s, i };
  const u = adxText(v.u, 64);
  if (u) out.u = u;
  if (typeof v.v === 'number' && v.v > 0) out.v = num(v.v, 0, 3000, 1);
  if (typeof v.ml === 'number' && v.ml > 0) out.ml = int(v.ml, 1, 3000, 250);
  return out;
}
export const adxMapKey = (a: string, s: string, u?: string | null): string => `${a}|${s}|${u || ''}`;
const adxEntryKey = (src: Src): string => `${src.a}|${src.s}|${src.i}`;
const srcMl = (src: Src, m: AdxMapping): number => src.ml ?? Math.round(m.ml * (src.v || 1));

/** One op from the native inbox (android/…/adx/AdxInbox.java pending()). */
export interface AdxOp {
  seq: number; sender: string; stream: string; id: string; rev: number;
  op: 'upsert' | 'delete';
  at?: number; zone?: string; value?: number; sub?: string; note?: string; origin?: string;
  attrs?: Record<string, string | number | boolean>;
}
/** What an upsert counts as: the drink and amount per unit, or with `total` the whole amount. */
export interface AdxResolved extends AdxMapping { total?: number }

/**
 * Applies ops from the inbox (src/adx.ts) in order. resolve(op) names the Schlabber drink and the
 * amount per unit for an upsert ({d, ml}), or with `total` the whole amount when the sender sends one.
 * Returns how many entries were added, changed or removed. Saved quietly: no count-up on the home screen.
 */
export function applyAdx(ops: AdxOp[], resolve: (op: AdxOp) => AdxResolved): number {
  const gone = new Set(S.adx.gone);
  let n = 0;
  for (const op of ops) {
    const key = `${op.sender}|${op.stream}|${op.id}`;
    const i = S.entries.findIndex((e) => e.src && adxEntryKey(e.src) === key);
    if (op.op === 'delete') {
      if (i >= 0) { const [e] = S.entries.splice(i, 1) as [Entry]; bump(e); changed('delete', e); n++; }
      continue;
    }
    if (gone.has(key)) continue;
    const m = resolve(op);
    const dr = (drink(m.d) || drink('wasser'))!;
    const src = cleanSrc({ a: op.sender, s: op.stream, i: op.id, u: op.sub, v: op.value, ml: op.attrs?.['intake.volume_ml'] ?? m.total });
    if (!src) continue;
    const at = int(op.at, 0, 4102444800000, Date.now());
    const fields = { day: dayOf(at), d: dr.id, n: dr.name, t: at, ml: Math.min(3000, srcMl(src, m)), pct: dr.pct, opt: undefined, src };
    const cur = i >= 0 ? S.entries[i] : undefined;
    if (cur) { Object.assign(cur, fields); bump(cur); changed('upsert', cur); }
    else { const e: Entry = { id: newId(), ...fields, r: 1 }; S.entries.push(e); changed('upsert', e); }
    n++;
  }
  if (n) { S.entries.sort((x, y) => x.t - y.t); save('quiet'); }
  return n;
}

/** Sets what a sender's drink counts as and updates the entries already received for it. */
export function setAdxMap(a: string, s: string, u: string, m: AdxMapping): void {
  const dr = drink(m.d);
  if (!dr) return;
  const clean = { d: dr.id, ml: int(m.ml, 10, 2000, 250) };
  S.adx.map[adxMapKey(a, s, u)] = clean;
  for (const e of S.entries) {
    if (!e.src || e.src.a !== a || e.src.s !== s || (e.src.u || '') !== (u || '')) continue;
    Object.assign(e, { d: dr.id, n: dr.name, pct: dr.pct, ml: Math.min(3000, srcMl(e.src, clean)) });
    bump(e);
    changed('upsert', e);
  }
  save();
}
export const adxMap = (a: string, s: string, u?: string | null): AdxMapping | null => S.adx.map[adxMapKey(a, s, u)] || null;

/* ------------------------------------------------------------------ drinks */
export function drink(id: string | null | undefined): Drink | null {
  const base = DRINKS.find((x) => x.id === id);
  if (base) {
    const edit = S.drinks.edits[base.id];
    // Spread keeps the language getters' current values; the edit overrides pct/ml.
    return { ...base, ...(edit || {}), builtin: true, edited: !!edit };
  }
  const c = S.drinks.custom.find((x) => x.id === id);
  return c ? { ...c, custom: true } : null;
}
/** An entry's name: its drink's current name in the active language, else the name it was saved with. */
export const entryName = (e: Entry): string => drink(e.d)?.name || e.n;
export const allDrinks = (): Drink[] => [...DRINKS.map((d) => drink(d.id)!), ...S.drinks.custom.map((c) => drink(c.id)!)];
export const quickDrinks = (): Drink[] => S.drinks.quick.map(drink).filter((d): d is Drink => !!d);
export const hyd = (ml: number, pct: number): number => Math.round((ml * pct) / 100);

/* ------------------------------------------------------------------ goal */
/** Age on a day, from the year and (if given) month of birth; without a month the birthday counts as 1 July. */
export function ageOn(p: Pick<Profile, 'born' | 'bornMonth'>, day: string): number {
  const [y, m] = day.split('-').map(Number) as [number, number];
  return y - p.born - (m < (p.bornMonth || 7) ? 1 : 0);
}
/** Water per kg of body weight by age: older bodies need a little less. */
export const perKgFor = (age: number): number => (age < 30 ? 30 : age <= 55 ? 28 : 26);

export type GoalInput = Pick<Profile, 'height' | 'weight' | 'born' | 'bornMonth' | 'sex' | 'activity'>;
/** The recommended daily goal for a profile, with the age it has on `day` (default today). */
export function calcGoal(p: GoalInput, day: string = today()): number {
  const h = p.height / 100;
  let w = p.weight;
  const ideal = 25 * h * h;
  if (w / (h * h) > 25) w = ideal + 0.25 * (w - ideal);
  const perKg = perKgFor(ageOn(p, day));
  const f = p.sex === 'm' ? 1 : p.sex === 'w' ? 0.92 : 0.96;
  const ml = w * perKg * f + ([0, 250, 500][p.activity] ?? 0);
  return Math.min(4000, Math.max(1500, Math.round(ml / 50) * 50));
}

export function goalOn(day: string): number {
  const g = S.goals;
  if (!g.length) return 2000;
  let ml = g[0]!.ml;
  for (const x of g) { if (x.from <= day) ml = x.ml; else break; }
  return ml;
}
/**
 * While the recommended goal is in use (the latest goal is what the profile recommended on the day it was
 * set), the goal follows the age: crossing 30 or 55 starts a new goal from today; past days keep theirs.
 * A goal the user chose differently, or a profile changed without taking its goal, is left alone.
 */
export function followAge(): void {
  const p = S.profile;
  if (!p) return;
  const td = today();
  const age = ageOn(p, td);
  let changed = p.age !== age;
  p.age = age;
  const last = S.goals[S.goals.length - 1];
  if (last && last.from < td && last.ml === calcGoal(p, last.from)) {
    const now = calcGoal(p, td);
    if (now !== last.ml) { S.goals.push({ from: td, ml: now }); changed = true; }
  }
  if (changed) save();
}
export function setGoal(ml: number): void {
  const td = today();
  S.goals = S.goals.filter((g) => g.from < td);
  S.goals.push({ from: td, ml: Math.min(6000, Math.max(500, Math.round(ml / 50) * 50)) });
  save();
}

/* ------------------------------------------------------------------ entries */
/** Day key for a moment, respecting "Neuer Tag beginnt um". */
export function dayOf(ts: number = Date.now()): string {
  return keyOf(new Date(ts - S.settings.dayStart * 3600000));
}
export const today = (): string => dayOf();

const newId = (): string => hex(10);

export function addEntry({ d, ml, day, t: at, opt }: { d: string; ml: number; day: string; t: number; opt?: MilkId }): Entry {
  const dr = drink(d);
  if (!dr) throw new Error(t('errors.unknownDrink'));
  const e: Entry = { id: newId(), day, d, n: dr.name, t: at, ml: Math.round(ml), pct: dr.pct, opt: dr.milk ? opt : undefined, r: 1 };
  S.entries.push(e);
  remember(e, true);
  changed('upsert', e);
  S.entries.sort((x, y) => x.t - y.t);
  save();
  return e;
}
/** The drinks last added here, newest first, each once; entries from other apps don't count.
 *  Ordered by when they were added (LastChoice.at); data from before that is ordered by drink time. */
export function recentDrinks(n: number): Drink[] {
  const ids = Object.entries(S.drinks.last).filter(([, l]) => l.at).sort(([, a], [, b]) => b.at! - a.at!).map(([id]) => id);
  for (let i = S.entries.length - 1; i >= 0 && ids.length < n + 20; i--) {
    const e = S.entries[i]!;
    if (!e.src && !ids.includes(e.d)) ids.push(e.d);
  }
  return ids.map(drink).filter((d): d is Drink => !!d).slice(0, n);
}

/** What was chosen for a drink last time, or null: the add sheet starts from it. */
export const lastChoice = (id: string): LastChoice | null => S.drinks.last[id] || null;
/** picked: added just now (not an edit of an older entry), which moves the drink to the front of the drink bar */
function remember(e: Entry, picked = false): void {
  // strictly after the previous pick, so two adds within one millisecond keep their order
  const at = picked ? Math.max(Date.now(), ...Object.values(S.drinks.last).map((l) => (l.at ?? 0) + 1)) : S.drinks.last[e.d]?.at;
  S.drinks.last[e.d] = { ml: e.ml, opt: e.opt, at };
}

export function updateEntry(id: string, patch: Partial<Pick<Entry, 'ml' | 'opt' | 'day' | 't'>>): void {
  const e = S.entries.find((x) => x.id === id);
  if (!e) return;
  Object.assign(e, patch);
  if (!e.src) remember(e);
  bump(e);
  changed('upsert', e);
  S.entries.sort((x, y) => x.t - y.t);
  save();
}
export function removeEntry(id: string): Entry | null {
  const i = S.entries.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const [e] = S.entries.splice(i, 1) as [Entry];
  bump(e);
  changed('delete', e);
  if (e.src) { const k = adxEntryKey(e.src); S.adx.gone = [...S.adx.gone.filter((x) => x !== k), k].slice(-MAX_GONE); }
  save();
  return e;
}
export function restoreEntry(e: Entry): void {
  if (S.entries.some((x) => x.id === e.id)) return;
  if (e.src) { const k = adxEntryKey(e.src); S.adx.gone = S.adx.gone.filter((x) => x !== k); }
  bump(e);   // above the delete's rev, so receivers take it back
  S.entries.push(e);
  changed('upsert', e);
  S.entries.sort((x, y) => x.t - y.t);
  save();
}
export const entriesOn = (day: string): Entry[] => S.entries.filter((e) => e.day === day).sort((a, b) => b.t - a.t);

/* ------------------------------------------------------------------ stats (memoized per save) */
let memo: Map<string, number> | null = null;
function totals(): Map<string, number> {
  if (memo) return memo;
  const map = new Map<string, number>();
  for (const e of S.entries) map.set(e.day, (map.get(e.day) || 0) + hyd(e.ml, e.pct));
  memo = map;
  return memo;
}
export const totalOn = (day: string): number => totals().get(day) || 0;
export const reached = (day: string): boolean => totalOn(day) >= goalOn(day);
export const firstDay = (): string => (S.entries.length ? S.entries.reduce((m, e) => (e.day < m ? e.day : m), S.entries[0]!.day) : today());

export function currentStreak(): number {
  let d = today(), n = 0;
  if (!reached(d)) d = addDays(d, -1);
  while (reached(d)) { n++; d = addDays(d, -1); }
  return n;
}

export interface HistoryStats { longest: number; earned: number; days: number; hits: number; avg: number; fullWeeks: number; start: string }
/** Walks the whole history once: longest streak, rewards earned, full Mon–Sun weeks, averages. */
export function history(): HistoryStats {
  const td = today();
  const start = firstDay();
  let run = 0, longest = 0, earned = 0, days = 0, hits = 0, sum = 0, fullWeeks = 0, weekHits = 0, weekLen = 0;
  for (let d = start; d <= td; d = addDays(d, 1)) {
    const ok = reached(d);
    days++; sum += totalOn(d);
    if (ok) { hits++; run++; longest = Math.max(longest, run); } else { earned += Math.floor(run / 7); run = 0; }
    if (weekday(d) === 0) { weekHits = 0; weekLen = 0; }
    weekLen++; if (ok) weekHits++;
    if (weekday(d) === 6 && weekLen === 7 && weekHits === 7) fullWeeks++;
  }
  earned += Math.floor(run / 7);
  return { longest, earned, days, hits, avg: days ? Math.round(sum / days) : 0, fullWeeks, start };
}

export const pendingRewards = (): number => Math.max(0, history().earned - S.animals.granted);
/** Opens one pending gift: unlocks a random locked animal (or a trophy when all are collected). */
export function claimRandomReward(): { ok: false } | { ok: true; id: string | null } {
  if (pendingRewards() < 1) return { ok: false };
  const locked = ANIMALS.filter((a) => !S.animals.unlocked.includes(a.id));
  let id: string | null = null;
  if (locked.length) {
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    id = locked[r[0]! % locked.length]!.id;
    S.animals.unlocked.push(id);
  }
  S.animals.granted++;
  save();
  return { ok: true, id };
}
export function setActiveAnimal(id: string): void {
  if (!S.animals.unlocked.includes(id)) return;
  S.animals.active = id;
  save();
}

/* ------------------------------------------------------------------ drinks management */
export function toggleQuick(id: string): void {
  const q = S.drinks.quick;
  const i = q.indexOf(id);
  if (i >= 0) q.splice(i, 1); else q.push(id);
  save();
}
export function moveQuick(id: string, dir: number): void {
  const q = S.drinks.quick;
  const i = q.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= q.length) return;
  [q[i], q[j]] = [q[j]!, q[i]!];
  save();
}
export function editBuiltin(id: string, patch: DrinkEdit): void {
  const base = DRINKS.find((x) => x.id === id);
  if (!base) return;
  const e: DrinkEdit = { ...(S.drinks.edits[id] || {}), ...patch };
  if (e.pct === base.pct) delete e.pct;
  if (e.ml === base.ml) delete e.ml;
  if (Object.keys(e).length) S.drinks.edits[id] = e; else delete S.drinks.edits[id];
  save();
}
export function resetBuiltin(id: string): void { delete S.drinks.edits[id]; save(); }
export function saveCustom(c: Omit<CustomDrink, 'id'> & { id?: string }): CustomDrink {
  const clean = sanitize({ drinks: { custom: [{ ...c, id: c.id || 'eigen-' + newId().slice(0, 10) }] } }).drinks.custom[0];
  if (!clean) throw new Error(t('errors.name'));
  const i = S.drinks.custom.findIndex((x) => x.id === clean.id);
  if (i >= 0) S.drinks.custom[i] = clean; else { S.drinks.custom.push(clean); S.drinks.quick.push(clean.id); }
  save();
  return clean;
}
export function deleteCustom(id: string): void {
  S.drinks.custom = S.drinks.custom.filter((x) => x.id !== id);
  S.drinks.quick = S.drinks.quick.filter((x) => x !== id);
  save();
}

/* ------------------------------------------------------------------ profile & settings */
export function setProfile(p: Partial<Profile>, goalMl: number | null): void {
  S.profile = sanitize({ profile: p }).profile;
  S.settings.profileChecked = Date.now();
  if (goalMl) setGoal(goalMl); else save();
}

const PROFILE_CHECK_MS = 365 * 864e5;
/** A year since the profile was last saved or confirmed: weight, height and activity may have changed. */
export const profileCheckDue = (): boolean => !!S.profile && Date.now() - S.settings.profileChecked > PROFILE_CHECK_MS;
/** "Still right": asks again in a year. */
export function confirmProfile(): void { S.settings.profileChecked = Date.now(); save('quiet'); }
export function setSetting<K extends 'dayStart' | 'sound' | 'lang'>(k: K, v: Settings[K]): void {
  if (k === 'dayStart') S.settings.dayStart = int(v, 0, 5, 0);
  else if (k === 'sound') S.settings.sound = !!v;
  else if (k === 'lang') { S.settings.lang = isLang(v) ? v : ''; setLang(S.settings.lang); }
  save();
}
export function dismiss(k: string, v: string): void { S.settings.dismissed[k] = v; save(); }
/** "Never ask again": the home screen stops suggesting to connect this app. */
export function neverOffer(pkg: string): void {
  if (!PACKAGE.test(pkg) || S.settings.adxNever.includes(pkg)) return;
  S.settings.adxNever = [...S.settings.adxNever, pkg].slice(-50);
  save('quiet');
}
