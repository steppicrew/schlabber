// ADX (App Data Exchange) in the Android app, both ways. Receiving: drinks other apps on the phone
// send to Schlabber, such as Steppi's Beer Counter. The native side (android/…/adx/) keeps an inbox
// the library fills even while this page is closed; here the inbox becomes entries. Which Schlabber
// drink and amount a sender's drink counts as is the user's choice (settings), with a guess from its
// stream and name. Sending: every change of an entry goes to apps like Kladde as two quantity
// streams in ml, the volume drunk and its hydration effect; an entry that came from another app
// says which one in the self-described attr schlabber.via, so receivers can tell it was relayed.
// In a browser everything here is a no-op.
import * as st from './store.js';
import { isNative, plugin } from './native.js';
import { t } from './i18n.js';

const Adx = plugin('Adx');

/* ------------------------------------------------------------------ default mapping */
// [stream, Schlabber drink, ml per unit, [[name hints, drink, ml?]…]]; the first matching hint wins.
const GUESS = {
  'drinks.beer': ['bier', 500, [[/radler|alster|shandy/, 'radler'], [/alkoholfrei|alcohol.?free|0[,.]0|\baf\b/, 'bier-af'],
    [/small|klein|0[,.]3|330/, 'bier', 330]]],
  'drinks.wine': ['wein-weiss', 200, [[/rot|red|rouge|tinto/, 'wein-rot'], [/ros[eé]/, 'wein-rose'],
    [/sekt|prosecco|champ|cava|cr[eé]mant/, 'sekt', 100], [/gl[uü]h|mulled/, 'gluehwein'], [/spritz|aperol/, 'aperol', 250]]],
  'drinks.schnapps': ['shot', 20, [[/lik[oö]r|liqueur|pfeffi|feigling/, 'shot-likoer']]],
  'drinks.cocktail': ['gin-tonic', 250, [[/aperol|spritz/, 'aperol'], [/lillet/, 'lillet']]],
  'drinks.coffee': ['kaffee-schwarz', 200, [[/latte/, 'latte', 300], [/cappu/, 'cappuccino', 200], [/espresso/, 'espresso', 30],
    [/americano/, 'americano', 250], [/kakao|cocoa/, 'kakao', 250], [/milch|milk|white/, 'kaffee-milch', 250]]],
  'drinks.water': ['wasser', 250, [[/sprudel|sparkling|mineral/, 'sprudel']]],
};

/** What a sender's drink counts as when the user hasn't chosen: {d, ml}. */
export function guess(stream, sub, label, defaults = {}) {
  const g = GUESS[stream?.key] || null;
  const name = `${sub || ''} ${label || ''}`.toLowerCase();
  let d = g ? g[0] : 'wasser', ml = g ? g[1] : 250;
  if (g) {
    const hit = g[2].find(([re]) => re.test(name));
    if (hit) { d = hit[1]; ml = hit[2] ?? st.drink(hit[1])?.ml ?? ml; }
  }
  const v = defaults['intake.volume_ml'];
  if (typeof v === 'number' && v > 0) ml = Math.round(v);
  return { d, ml };
}

/* ------------------------------------------------------------------ senders (cached for the settings) */
let senders = [];
const listeners = new Set();
export const knownSenders = () => senders;
export const onSenders = (fn) => listeners.add(fn);

function streamOf(sender, key) {
  return senders.find((x) => x.packageName === sender)?.streams.find((s) => s.key === key) || null;
}
export function subLabel(stream, sub) {
  return stream?.subs.find((s) => s.key === sub)?.label || sub || stream?.name || t('common.drink');
}

/** The mapping for (sender, stream, sub): the user's choice, else the guess. */
export function mappingFor(sender, streamKey, sub) {
  const chosen = st.adxMap(sender, streamKey, sub);
  if (chosen) return chosen;
  const stream = streamOf(sender, streamKey) || { key: streamKey, subs: [] };
  const def = stream.subs.find((s) => s.key === sub)?.attrs || {};
  return guess(stream, sub, subLabel(stream, sub), def);
}

let sendersJson = '';
async function refreshSenders() {
  const list = (await Adx.senders()).senders || [];
  const json = JSON.stringify(list);
  if (json === sendersJson) return;
  senders = list;
  sendersJson = json;
  listeners.forEach((fn) => fn());
}

/* ------------------------------------------------------------------ inbox → entries */
let running = null;
let again = false;
let onApplied = () => {};

/** Applies everything waiting in the inbox; overlapping calls collapse into one more run. */
export function pull() {
  if (!Adx) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      await refreshSenders();
      for (;;) {
        const { ops } = await Adx.pending();
        if (!ops.length) break;
        const n = st.applyAdx(ops, (op) => {
          const m = mappingFor(op.sender, op.stream, op.sub);
          // A quantity in ml or l carries the amount itself, a counter how many units.
          const stream = streamOf(op.sender, op.stream);
          const factor = stream?.kind === 'quantity' ? { ml: 1, l: 1000 }[stream.unit] : undefined;
          return factor && typeof op.value === 'number' ? { ...m, total: Math.round(op.value * factor) } : m;
        });
        await Adx.ack({ seq: ops[ops.length - 1].seq });
        if (n) onApplied(n);
        if (ops.length < 500) break;
      }
    } catch (e) {
      console.warn('ADX pull failed', e);
    } finally {
      running = null;
      if (again) { again = false; pull(); }
    }
  })();
  return running;
}

export async function revoke(packageName) {
  await Adx.revoke({ packageName });
  await refreshSenders();
}

/* ------------------------------------------------------------------ sending */
const VOLUME = 'drinks.volume';
const HYDRATION = 'drinks.hydration';
// Names and labels go out in the active language; a language change re-describes the streams (flush).
const via = () => ({ key: 'schlabber.via', label: t('adx.via'), type: 'string' });
const VIA_KEY = 'schlabber.via';

/** Apps known to take Schlabber's data, suggested with a Play link while none is installed. */
export const KNOWN_RECEIVERS = [{ packageName: 'de.steppicrew.kladde', label: 'Kladde', aboutKey: 'adx.kladdeAbout' }];

/** The drinks as subs: every drink with an entry, plus the quick list, named as Schlabber names them. */
function subs() {
  const ids = new Set([...st.state().drinks.quick, ...st.state().entries.map((e) => e.d)]);
  return [...ids].map((id) => st.drink(id)).filter(Boolean)
    .map((d) => ({ key: d.id.slice(0, 64), label: d.name.slice(0, 64) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));
}

function streams() {
  const list = subs();
  return [
    { key: VOLUME, name: t('adx.stream.volume'), kind: 'quantity', unit: 'ml', subs: list, attrs: ['intake.volume_ml', 'intake.abv_pct', via()] },
    { key: HYDRATION, name: t('adx.stream.hydration'), kind: 'quantity', unit: 'ml', subs: list, attrs: [via()] },
  ];
}

/** One entry change as ops for both streams. Hydration below zero (strong spirits) is sent as 0. */
function opsFor({ op, e }) {
  if (op === 'delete') return [VOLUME, HYDRATION].map((stream) => ({ op, stream, id: e.id, rev: e.r }));
  const from = e.src ? { [VIA_KEY]: e.src.a } : {};
  const abv = st.drink(e.d)?.abv;
  const base = { op, id: e.id, rev: e.r, at: e.t, sub: e.d.slice(0, 64) };
  return [
    { ...base, stream: VOLUME, value: e.ml, attrs: { 'intake.volume_ml': e.ml, ...(abv > 0 ? { 'intake.abv_pct': abv } : {}), ...from } },
    { ...base, stream: HYDRATION, value: Math.max(0, st.hyd(e.ml, e.pct)), attrs: from },
  ];
}

/*
 * What the receivers were last told about the streams (names, attr labels, drink labels – all in the
 * active language). Kept across starts, so a new drink, a renamed one or another language (also a
 * changed system language between starts) goes out as a describe before the next ops.
 */
const DESC_KEY = 'schlabber-adx-described';
let describedJson = '';
const describedNow = () => JSON.stringify(streams());
function rememberDescribed(json) { describedJson = json; try { localStorage.setItem(DESC_KEY, json); } catch { /* private mode */ } }

/** Hands every pending change to the native outbox; a changed description goes out first. */
function flush() {
  const ops = st.takeChanges().flatMap(opsFor);
  const json = describedNow();
  if (json !== describedJson) {
    if (describedJson) streams().forEach((stream) => Adx.describe({ stream }).catch((e) => console.warn('ADX describe failed', e)));
    rememberDescribed(json);
  }
  if (ops.length) Adx.enqueue({ ops }).catch((e) => console.warn('ADX enqueue failed', e));
}

let targets = [];
let receivers = [];
export const sendTargets = () => targets;
export const installedReceivers = () => receivers;

/** Reloads receivers and targets; tells the settings when something changed. */
export async function refreshTargets() {
  if (!Adx) return;
  const before = JSON.stringify([targets, receivers]);
  [targets, receivers] = await Promise.all([Adx.targets().then((r) => r.targets), Adx.receivers().then((r) => r.receivers)]);
  if (JSON.stringify([targets, receivers]) !== before) listeners.forEach((fn) => fn());
}

/** Opens the receiver's approval screen; resolves with its answer. */
export async function connect(target) {
  const status = await Adx.connect({ target, appLabel: 'Schlabber', streams: streams() });
  await refreshTargets();
  return status;
}

/** Sends all earlier entries to one connected app, on the user's request; resolves with how many ops. */
export async function backfill(target) {
  for (const stream of streams()) await Adx.describe({ stream });
  const ops = st.state().entries.flatMap((e) => opsFor({ op: 'upsert', e }));
  let queued = 0;
  for (let i = 0; i < ops.length; i += 500) queued += (await Adx.backfill({ target, ops: ops.slice(i, i + 500) })).queued;
  await refreshTargets();
  return queued;
}

export async function stopSending(target) {
  await Adx.disconnect({ target });
  await refreshTargets();
}

export async function sendNow(target) {
  await Adx.sendNow({ target });
  await refreshTargets();
}

/** Starts listening: on start, on every arrival and whenever the app comes back. */
export function startAdx(applied) {
  if (!isNative() || !Adx) return;
  onApplied = applied;
  try { describedJson = localStorage.getItem(DESC_KEY) || ''; } catch { /* private mode */ }
  if (!describedJson) rememberDescribed(describedNow());   // first start: nothing was described yet
  st.recordChanges();
  st.onChange(flush);
  flush();   // describes again if names changed since the last start (e.g. the system language)
  Adx.addListener('inbox', () => pull());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { pull(); refreshTargets().catch(() => {}); } });
  pull();
  refreshTargets().catch(() => {});
}
