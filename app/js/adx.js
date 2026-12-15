// ADX (App Data Exchange) in the Android app: drinks other apps on the phone send to Schlabber,
// such as Steppi's Beer Counter. The native side (android/…/adx/) keeps an inbox the library fills
// even while this page is closed; here the inbox becomes entries. Which Schlabber drink and amount a
// sender's drink counts as is the user's choice (settings), with a guess from its stream and name.
// In a browser everything here is a no-op.
import * as st from './store.js';
import { isNative, plugin } from './native.js';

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
  return stream?.subs.find((s) => s.key === sub)?.label || sub || stream?.name || 'Getränk';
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

/** Starts listening: on start, on every arrival and whenever the app comes back. */
export function startAdx(applied) {
  if (!isNative() || !Adx) return;
  onApplied = applied;
  Adx.addListener('inbox', () => pull());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  pull();
}
