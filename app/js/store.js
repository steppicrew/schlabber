// State, persistence, validation and all calculations. Data never leaves the device.
import { ANIMALS, CATEGORIES, DEFAULT_QUICK, DRINKS, OLD_DEFAULT_PCT, SHAPES, alcoholPct, safeColor } from './data.js';
import { LANGS, setLang, t } from './i18n.js';

const KEY = 'schlabber.v1';
export const MAX_IMPORT = 2 * 1024 * 1024;
const MAX_ENTRIES = 50000;
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/* ------------------------------------------------------------------ dates */
const pad = (n) => String(n).padStart(2, '0');
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const isKey = (k) => typeof k === 'string' && /^(20\d\d)-\d{2}-\d{2}$/.test(k) && keyOf(parseKey(k)) === k;
/** Monday-based weekday 0..6 */
export const weekday = (k) => (parseKey(k).getDay() + 6) % 7;
export const mondayOf = (k) => addDays(k, -weekday(k));

/* ------------------------------------------------------------------ state */
let S = null;
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export const state = () => S;

const DATA_VERSION = 2;   // 2 = drink values based on water content (Nov 2026)
const PUSH_EVERY = [60, 90, 120, 180];
const freshPush = () => ({ on: false, id: '', from: 9, to: 21, every: 120, sent: '' });

function fresh() {
  return {
    v: DATA_VERSION,
    profile: null,
    goals: [],
    entries: [],
    // last: what was chosen the last time a drink was saved here ({ ml, opt }), offered again next time
    drinks: { quick: [...DEFAULT_QUICK], edits: {}, custom: [], last: {} },
    animals: { unlocked: ['katze'], active: 'katze', granted: 0 },
    // Android app only: drinks from other apps (ADX). map: "<app>|<stream>|<sub>" → { d, ml };
    // gone: "<app>|<stream>|<id>" of received entries deleted here, so the sender can't bring them back.
    adx: { map: {}, gone: [] },
    // lang: '' follows the system language, else 'de' or 'en'
    settings: { dayStart: 0, sound: true, lang: '', lastBackup: 0, dismissed: {}, push: freshPush() },
  };
}

export function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { /* private mode */ }
  try { S = raw ? sanitize(safeParse(raw)) : fresh(); } catch { S = fresh(); }
  if (S.v < DATA_VERSION) { migrateEntries(S); S.v = DATA_VERSION; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* ignore */ } }
  setLang(S.settings.lang);
  try { navigator.storage?.persist?.(); } catch { /* optional */ }
  return S;
}

let saveFailed = false;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch { saveFailed = true; }
  memo = null;
  listeners.forEach((fn) => fn());
}
export const saveProblem = () => saveFailed;

/** Deletes everything except the language choice. */
export function resetAll() { const lang = S.settings.lang; S = fresh(); S.settings.lang = lang; save(); }

/* ------------------------------------------------------------------ validation */
/** JSON.parse that drops prototype-polluting keys. */
export function safeParse(text) {
  return JSON.parse(text, (k, v) => (BAD_KEYS.has(k) ? undefined : v));
}
const num = (v, min, max, def) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const int = (v, min, max, def) => Math.round(num(v, min, max, def));
const str = (v, max, def = '') => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : def);
const idOk = (v) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);
const plain = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);

/** Build a clean state from untrusted input: only known fields, clamped numbers. Throws if hopeless. */
export function sanitize(input) {
  if (!plain(input)) throw new Error(t('errors.format'));
  const out = fresh();
  out.v = input.v === DATA_VERSION ? DATA_VERSION : 1;
  const p = input.profile;
  if (plain(p)) {
    out.profile = {
      name: str(p.name, 30),
      sex: ['w', 'm', 'd'].includes(p.sex) ? p.sex : 'w',
      age: int(p.age, 10, 110, 28),
      height: int(p.height, 100, 230, 170),
      weight: int(p.weight, 30, 250, 65),
      activity: int(p.activity, 0, 2, 1),
    };
  }
  if (Array.isArray(input.goals)) {
    const seen = new Map();
    for (const g of input.goals.slice(0, 2000)) {
      if (plain(g) && isKey(g.from)) seen.set(g.from, int(g.ml, 500, 6000, 2000));
    }
    out.goals = [...seen].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([from, ml]) => ({ from, ml }));
  }
  const d = input.drinks;
  if (plain(d)) {
    if (Array.isArray(d.custom)) {
      for (const c of d.custom.slice(0, 200)) {
        if (!plain(c) || !idOk(c.id) || !c.id.startsWith('eigen-')) continue;
        if (out.drinks.custom.some((x) => x.id === c.id)) continue;
        const name = str(c.name, 30);
        if (!name) continue;
        out.drinks.custom.push({
          id: c.id, name,
          cat: CATEGORIES.some((k) => k.id === c.cat) ? c.cat : 'andere',
          shape: SHAPES.includes(c.shape) ? c.shape : 'glass',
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
        const clean = {};
        if (typeof e.pct === 'number') clean.pct = int(e.pct, -400, 200, 100);
        if (typeof e.ml === 'number') clean.ml = int(e.ml, 10, 2000, 250);
        if (Object.keys(clean).length) out.drinks.edits[id] = clean;
      }
    }
    if (plain(d.last)) {
      const known = (id) => DRINKS.some((x) => x.id === id) || out.drinks.custom.some((x) => x.id === id);
      for (const [id, l] of Object.entries(d.last).slice(0, 300)) {
        if (!idOk(id) || !known(id) || !plain(l)) continue;
        out.drinks.last[id] = { ml: int(l.ml, 10, 3000, 250), opt: ['kuh', 'hafer'].includes(l.opt) ? l.opt : undefined };
      }
    }
    if (Array.isArray(d.quick)) {
      const known = (id) => DRINKS.some((x) => x.id === id) || out.drinks.custom.some((x) => x.id === id);
      out.drinks.quick = [...new Set(d.quick.filter((id) => idOk(id) && known(id)))].slice(0, 30);
    }
  }
  if (Array.isArray(input.entries)) {
    const ids = new Set();
    for (const e of input.entries.slice(0, MAX_ENTRIES)) {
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
        opt: ['kuh', 'hafer'].includes(e.opt) ? e.opt : undefined,
        src: cleanSrc(e.src),
        r: int(e.r, 1, 1e9, 1),
      });
    }
  }
  const x = input.adx;
  if (plain(x)) {
    if (plain(x.map)) {
      for (const [k, m] of Object.entries(x.map).slice(0, 2000)) {
        if (typeof k !== 'string' || k.length > 300 || !plain(m) || !idOk(m.d)) continue;
        out.adx.map[k] = { d: m.d, ml: int(m.ml, 10, 2000, 250) };
      }
    }
    if (Array.isArray(x.gone)) out.adx.gone = x.gone.filter((k) => typeof k === 'string' && k.length <= 300).slice(-MAX_GONE);
  }
  const a = input.animals;
  if (plain(a)) {
    const valid = (id) => ANIMALS.some((x) => x.id === id);
    const unlocked = Array.isArray(a.unlocked) ? a.unlocked.filter(valid) : [];
    out.animals.unlocked = [...new Set(['katze', ...unlocked])];
    out.animals.active = valid(a.active) && out.animals.unlocked.includes(a.active) ? a.active : 'katze';
    out.animals.granted = int(a.granted, 0, 10000, 0);
  }
  const s = input.settings;
  if (plain(s)) {
    out.settings.dayStart = int(s.dayStart, 0, 5, 0);
    out.settings.sound = s.sound !== false;
    out.settings.lang = LANGS.includes(s.lang) ? s.lang : '';
    out.settings.lastBackup = int(s.lastBackup, 0, 4102444800000, 0);
    if (plain(s.dismissed)) {
      for (const [k, v] of Object.entries(s.dismissed).slice(0, 50)) {
        if (/^[a-z]{1,20}$/.test(k) && typeof v === 'string' && v.length <= 20) out.settings.dismissed[k] = v;
      }
    }
    if (plain(s.push)) out.settings.push = cleanPush(s.push);
  }
  return out;
}

function cleanPush(p) {
  const id = typeof p.id === 'string' && /^[0-9a-f]{32}$/.test(p.id) ? p.id : '';
  return {
    on: p.on === true && !!id, id,
    from: int(p.from, 5, 14, 9), to: int(p.to, 15, 23, 21),
    every: PUSH_EVERY.includes(p.every) ? p.every : 120,
    sent: typeof p.sent === 'string' ? p.sent.slice(0, 60) : '',
  };
}
export function setPush(patch) { S.settings.push = cleanPush({ ...S.settings.push, ...patch }); save(); }
export const newDeviceId = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };

/** Entries saved with an old default value get the new water-based value (own edits stay untouched). */
function migrateEntries(state) {
  for (const e of state.entries) {
    const base = DRINKS.find((x) => x.id === e.d);
    if (base && !state.drinks.edits[e.d] && OLD_DEFAULT_PCT[e.d] === e.pct) e.pct = base.pct;
  }
}

/** Merge a validated backup into the current state. Nothing already here is lost. */
export function importBackup(text) {
  if (typeof text !== 'string' || text.length > MAX_IMPORT) throw new Error(t('errors.tooBig'));
  let obj;
  try { obj = safeParse(text.trim()); } catch { throw new Error(t('errors.invalid')); }
  if (!plain(obj) || obj.app !== 'schlabber' || !plain(obj.data)) throw new Error(t('errors.invalid'));
  const b = sanitize(obj.data);
  if (b.v < DATA_VERSION) migrateEntries(b);
  const before = S.entries.length;
  const ids = new Set(S.entries.map((e) => e.id));
  for (const e of b.entries) if (!ids.has(e.id)) S.entries.push(e);
  if (!S.profile && b.profile) S.profile = b.profile;
  const goals = new Map(b.goals.map((g) => [g.from, g.ml]));
  for (const g of S.goals) goals.set(g.from, g.ml);
  S.goals = [...goals].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([from, ml]) => ({ from, ml }));
  for (const c of b.drinks.custom) if (!S.drinks.custom.some((x) => x.id === c.id)) S.drinks.custom.push(c);
  for (const [id, e] of Object.entries(b.drinks.edits)) if (!S.drinks.edits[id]) S.drinks.edits[id] = e;
  for (const [k, m] of Object.entries(b.adx.map)) if (!S.adx.map[k]) S.adx.map[k] = m;
  S.animals.unlocked = [...new Set([...S.animals.unlocked, ...b.animals.unlocked])];
  S.animals.granted = Math.max(S.animals.granted, b.animals.granted);
  S.entries.sort((x, y) => x.t - y.t);
  save();
  return S.entries.length - before;
}

export function exportBackup() {
  S.settings.lastBackup = Date.now();
  save();
  const data = { ...S, settings: { ...S.settings, push: undefined } };   // reminder sign-up is per phone
  return JSON.stringify({ app: 'schlabber', v: 1, exported: new Date().toISOString(), data });
}

/* ------------------------------------------------------------------ changes for other apps (ADX) */
// Every change of an entry, in order, for app/js/adx.js to hand to the native outbox. `r` is the
// entry's revision: raised on every change and on delete, so receivers keep only the newest.
// Housekeeping (reset, backup import, migrations) sends nothing.
const changes = [];
let recording = false;
/** Only the Android app sends; in a browser nothing would ever take the changes. */
export const recordChanges = () => { recording = true; };
export const takeChanges = () => changes.splice(0);
const changed = (op, e) => { if (recording) changes.push({ op, e: { ...e } }); };
const bump = (e) => { e.r = (e.r || 1) + 1; };

/* ------------------------------------------------------------------ drinks from other apps (ADX) */
const MAX_GONE = 5000;
const adxText = (v, max) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);
/** Where a received entry came from: app package, stream, the sender's id and sub, count, explicit volume. */
function cleanSrc(v) {
  if (!plain(v)) return undefined;
  const a = adxText(v.a, 200), s = adxText(v.s, 64), i = adxText(v.i, 128);
  if (!a || !s || !i) return undefined;
  const out = { a, s, i };
  const u = adxText(v.u, 64);
  if (u) out.u = u;
  if (typeof v.v === 'number' && v.v > 0) out.v = num(v.v, 0, 3000, 1);
  if (typeof v.ml === 'number' && v.ml > 0) out.ml = int(v.ml, 1, 3000, 250);
  return out;
}
export const adxMapKey = (a, s, u) => `${a}|${s}|${u || ''}`;
const adxEntryKey = (src) => `${src.a}|${src.s}|${src.i}`;
const srcMl = (src, m) => src.ml ?? Math.round(m.ml * (src.v || 1));

/**
 * Applies ops from the inbox (app/js/adx.js) in order. resolve(op) names the Schlabber drink and the
 * amount per unit for an upsert ({d, ml}), or with `total` the whole amount when the sender sends one.
 * Returns how many entries were added, changed or removed.
 */
export function applyAdx(ops, resolve) {
  const gone = new Set(S.adx.gone);
  let n = 0;
  for (const op of ops) {
    const key = `${op.sender}|${op.stream}|${op.id}`;
    const i = S.entries.findIndex((e) => e.src && adxEntryKey(e.src) === key);
    if (op.op === 'delete') {
      if (i >= 0) { const [e] = S.entries.splice(i, 1); bump(e); changed('delete', e); n++; }
      continue;
    }
    if (gone.has(key)) continue;
    const m = resolve(op);
    const dr = drink(m.d) || drink('wasser');
    const src = cleanSrc({ a: op.sender, s: op.stream, i: op.id, u: op.sub, v: op.value, ml: op.attrs?.['intake.volume_ml'] ?? m.total });
    if (!src) continue;
    const t = int(op.at, 0, 4102444800000, Date.now());
    const fields = { day: dayOf(t), d: dr.id, n: dr.name, t, ml: Math.min(3000, srcMl(src, m)), pct: dr.pct, opt: undefined, src };
    if (i >= 0) { Object.assign(S.entries[i], fields); bump(S.entries[i]); changed('upsert', S.entries[i]); }
    else { const e = { id: newId(), ...fields, r: 1 }; S.entries.push(e); changed('upsert', e); }
    n++;
  }
  if (n) { S.entries.sort((x, y) => x.t - y.t); save(); }
  return n;
}

/** Sets what a sender's drink counts as and updates the entries already received for it. */
export function setAdxMap(a, s, u, m) {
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
export const adxMap = (a, s, u) => S.adx.map[adxMapKey(a, s, u)] || null;

/* ------------------------------------------------------------------ drinks */
export function drink(id) {
  const base = DRINKS.find((x) => x.id === id);
  if (base) return { ...base, ...(S.drinks.edits[id] || {}), builtin: true, edited: !!S.drinks.edits[id] };
  const c = S.drinks.custom.find((x) => x.id === id);
  return c ? { ...c, custom: true } : null;
}
/** An entry's name: its drink's current name in the active language, else the name it was saved with. */
export const entryName = (e) => drink(e.d)?.name || e.n;
export const allDrinks = () => [...DRINKS.map((d) => drink(d.id)), ...S.drinks.custom.map((c) => drink(c.id))];
export const quickDrinks = () => S.drinks.quick.map(drink).filter(Boolean);
export const hyd = (ml, pct) => Math.round((ml * pct) / 100);
export { alcoholPct };

/* ------------------------------------------------------------------ goal */
export function calcGoal(p) {
  const h = p.height / 100;
  let w = p.weight;
  const ideal = 25 * h * h;
  if (w / (h * h) > 25) w = ideal + 0.25 * (w - ideal);
  const perKg = p.age < 30 ? 30 : p.age <= 55 ? 28 : 26;
  const f = p.sex === 'm' ? 1 : p.sex === 'w' ? 0.92 : 0.96;
  const ml = w * perKg * f + [0, 250, 500][p.activity];
  return Math.min(4000, Math.max(1500, Math.round(ml / 50) * 50));
}

export function goalOn(day) {
  const g = S.goals;
  if (!g.length) return 2000;
  let ml = g[0].ml;
  for (const x of g) { if (x.from <= day) ml = x.ml; else break; }
  return ml;
}
export function setGoal(ml) {
  const t = today();
  S.goals = S.goals.filter((g) => g.from < t);
  S.goals.push({ from: t, ml: Math.min(6000, Math.max(500, Math.round(ml / 50) * 50)) });
  save();
}

/* ------------------------------------------------------------------ entries */
/** Day key for a moment, respecting "Neuer Tag beginnt um". */
export function dayOf(ts = Date.now()) {
  return keyOf(new Date(ts - S.settings.dayStart * 3600000));
}
export const today = () => dayOf();

const newId = () => {
  const b = new Uint8Array(10);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
};

export function addEntry({ d, ml, day, t, opt }) {
  const dr = drink(d);
  if (!dr) throw new Error(t('errors.unknownDrink'));
  const e = { id: newId(), day, d, n: dr.name, t, ml: Math.round(ml), pct: dr.pct, opt: dr.milk ? opt : undefined, r: 1 };
  S.entries.push(e);
  remember(e);
  changed('upsert', e);
  S.entries.sort((x, y) => x.t - y.t);
  save();
  return e;
}
/** The drinks last drunk here, newest first, each once; entries from other apps don't count. */
export function recentDrinks(n) {
  const out = [], seen = new Set();
  for (let i = S.entries.length - 1; i >= 0 && out.length < n; i--) {
    const e = S.entries[i];
    if (e.src || seen.has(e.d)) continue;
    seen.add(e.d);
    const d = drink(e.d);
    if (d) out.push(d);
  }
  return out;
}

/** What was chosen for a drink last time, or null: the add sheet starts from it. */
export const lastChoice = (id) => S.drinks.last[id] || null;
function remember(e) { S.drinks.last[e.d] = { ml: e.ml, opt: e.opt }; }

export function updateEntry(id, patch) {
  const e = S.entries.find((x) => x.id === id);
  if (!e) return;
  Object.assign(e, patch);
  if (!e.src) remember(e);
  bump(e);
  changed('upsert', e);
  S.entries.sort((x, y) => x.t - y.t);
  save();
}
export function removeEntry(id) {
  const i = S.entries.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const [e] = S.entries.splice(i, 1);
  bump(e);
  changed('delete', e);
  if (e.src) S.adx.gone = [...S.adx.gone.filter((k) => k !== adxEntryKey(e.src)), adxEntryKey(e.src)].slice(-MAX_GONE);
  save();
  return e;
}
export function restoreEntry(e) {
  if (S.entries.some((x) => x.id === e.id)) return;
  if (e.src) S.adx.gone = S.adx.gone.filter((k) => k !== adxEntryKey(e.src));
  bump(e);   // above the delete's rev, so receivers take it back
  S.entries.push(e);
  changed('upsert', e);
  S.entries.sort((x, y) => x.t - y.t);
  save();
}
export const entriesOn = (day) => S.entries.filter((e) => e.day === day).sort((a, b) => b.t - a.t);

/* ------------------------------------------------------------------ stats (memoized per save) */
let memo = null;
function totals() {
  if (memo) return memo;
  const map = new Map();
  for (const e of S.entries) map.set(e.day, (map.get(e.day) || 0) + hyd(e.ml, e.pct));
  memo = { map };
  return memo;
}
export const totalOn = (day) => totals().map.get(day) || 0;
export const reached = (day) => totalOn(day) >= goalOn(day);
export const firstDay = () => (S.entries.length ? S.entries.reduce((m, e) => (e.day < m ? e.day : m), S.entries[0].day) : today());

export function currentStreak() {
  let d = today(), n = 0;
  if (!reached(d)) d = addDays(d, -1);
  while (reached(d)) { n++; d = addDays(d, -1); }
  return n;
}

/** Walks the whole history once: longest streak, rewards earned, full Mon–Sun weeks, averages. */
export function history() {
  const t = today();
  const start = firstDay();
  let run = 0, longest = 0, earned = 0, days = 0, hits = 0, sum = 0, fullWeeks = 0, weekHits = 0, weekLen = 0;
  for (let d = start; d <= t; d = addDays(d, 1)) {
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

export const pendingRewards = () => Math.max(0, history().earned - S.animals.granted);
/** Opens one pending gift: unlocks a random locked animal (or a trophy when all are collected). */
export function claimRandomReward() {
  if (pendingRewards() < 1) return { ok: false };
  const locked = ANIMALS.filter((a) => !S.animals.unlocked.includes(a.id));
  let id = null;
  if (locked.length) {
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    id = locked[r[0] % locked.length].id;
    S.animals.unlocked.push(id);
  }
  S.animals.granted++;
  save();
  return { ok: true, id };
}
export function setActiveAnimal(id) {
  if (!S.animals.unlocked.includes(id)) return;
  S.animals.active = id;
  save();
}

/* ------------------------------------------------------------------ drinks management */
export function toggleQuick(id) {
  const q = S.drinks.quick;
  const i = q.indexOf(id);
  if (i >= 0) q.splice(i, 1); else q.push(id);
  save();
}
export function moveQuick(id, dir) {
  const q = S.drinks.quick;
  const i = q.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= q.length) return;
  [q[i], q[j]] = [q[j], q[i]];
  save();
}
export function editBuiltin(id, patch) {
  const base = DRINKS.find((x) => x.id === id);
  if (!base) return;
  const e = { ...(S.drinks.edits[id] || {}), ...patch };
  if (e.pct === base.pct) delete e.pct;
  if (e.ml === base.ml) delete e.ml;
  if (Object.keys(e).length) S.drinks.edits[id] = e; else delete S.drinks.edits[id];
  save();
}
export function resetBuiltin(id) { delete S.drinks.edits[id]; save(); }
export function saveCustom(c) {
  const clean = sanitize({ drinks: { custom: [{ ...c, id: c.id || 'eigen-' + newId().slice(0, 10) }] } }).drinks.custom[0];
  if (!clean) throw new Error(t('errors.name'));
  const i = S.drinks.custom.findIndex((x) => x.id === clean.id);
  if (i >= 0) S.drinks.custom[i] = clean; else { S.drinks.custom.push(clean); S.drinks.quick.push(clean.id); }
  save();
  return clean;
}
export function deleteCustom(id) {
  S.drinks.custom = S.drinks.custom.filter((x) => x.id !== id);
  S.drinks.quick = S.drinks.quick.filter((x) => x !== id);
  save();
}

/* ------------------------------------------------------------------ profile & settings */
export function setProfile(p, goalMl) {
  S.profile = sanitize({ profile: p }).profile;
  if (goalMl) setGoal(goalMl); else save();
}
export function setSetting(k, v) {
  if (k === 'dayStart') S.settings.dayStart = int(v, 0, 5, 0);
  else if (k === 'sound') S.settings.sound = !!v;
  else if (k === 'lang') { S.settings.lang = LANGS.includes(v) ? v : ''; setLang(S.settings.lang); }
  save();
}
export function dismiss(k, v) { S.settings.dismissed[k] = v; save(); }
