// ADX (App Data Exchange) in the Android app, both ways. Receiving: drinks other apps on the phone
// send to Schlabber, such as Steppi's Beer Counter. The native side (android/…/adx/) keeps an inbox
// the library fills even while this page is closed; here the inbox becomes entries. Which Schlabber
// drink and amount a sender's drink counts as is the user's choice (settings), with a guess from its
// stream and name. Sending: every change of an entry goes to apps like Kladde as two quantity
// streams in ml, the volume drunk and its hydration effect; an entry that came from another app
// says which one in the self-described attr schlabber.via, so receivers can tell it was relayed.
// In a browser everything here is a no-op.
import { create } from 'zustand';
import * as st from './store.ts';
import { isNative, plugin, type Listener } from './native.ts';
import { t } from './i18n/index.ts';

/* ------------------------------------------------------------------ the native plugin (android/…/adx/AdxPlugin.java) */
type AttrValue = string | number | boolean;
export interface SenderSub { key: string; label?: string; attrs?: Record<string, AttrValue> }
export interface SenderStream { key: string; name: string; kind: string; unit?: string; accepted: boolean; subs: SenderSub[] }
export interface Sender { packageName: string; label: string; state: string; streams: SenderStream[] }
export interface Target { packageName: string; label: string; state: string; queued: number; acceptedStreams?: string[]; pausedStreams?: string[] }
export interface Receiver { packageName: string; label: string; supported: boolean }
interface AttrSpec { key: string; label: string; type: string }
interface SubSpec { key: string; label: string; attrs?: Record<string, number> }
interface StreamSpec { key: string; name: string; kind: 'quantity'; unit: 'ml'; subs: SubSpec[]; attrs: (string | AttrSpec)[] }
type OutOp = { op: 'delete'; stream: string; id: string; rev: number }
  | { op: 'upsert'; stream: string; id: string; rev: number; at: number; sub: string; value: number; attrs: Record<string, AttrValue> };
interface AdxPlugin {
  pending(): Promise<{ ops: st.AdxOp[] }>;
  ack(o: { seq: number }): Promise<void>;
  senders(): Promise<{ senders?: Sender[] }>;
  revoke(o: { packageName: string }): Promise<void>;
  receivers(): Promise<{ receivers: Receiver[] }>;
  targets(): Promise<{ targets: Target[] }>;
  connect(o: { target: string; appLabel: string; streams: StreamSpec[] }): Promise<Target>;
  enqueue(o: { ops: OutOp[] }): Promise<{ queued: number }>;
  backfill(o: { target: string; ops: OutOp[] }): Promise<{ queued: number }>;
  describe(o: { stream: StreamSpec }): Promise<{ queued: number }>;
  disconnect(o: { target: string }): Promise<void>;
  sendNow(o: { target: string }): Promise<void>;
  addListener(event: 'inbox', fn: () => void): Promise<Listener>;
}

const Adx = plugin<AdxPlugin>('Adx');
const need = (): AdxPlugin => {
  if (!Adx) throw new Error(t('common.failed'));
  return Adx;
};

/** What the settings show: senders, send targets and installed receivers, refreshed from the plugin. */
interface AdxStore { senders: Sender[]; targets: Target[]; receivers: Receiver[] }
export const useAdx = create<AdxStore>()(() => ({ senders: [], targets: [], receivers: [] }));

/* ------------------------------------------------------------------ default mapping */
// [stream, Schlabber drink, ml per unit, [[name hints, drink, ml?]…]]; the first matching hint wins.
type Guess = [string, number, [RegExp, string, number?][]];
const GUESS: Record<string, Guess> = {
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

type StreamLike = Pick<SenderStream, 'key'> & Partial<Pick<SenderStream, 'subs' | 'name'>>;

/** What a sender's drink counts as when the user hasn't chosen: {d, ml}. */
export function guess(stream: StreamLike | null, sub: string | undefined, label: string, defaults: Record<string, AttrValue> = {}): st.AdxMapping {
  const g = (stream && GUESS[stream.key]) || null;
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
function streamOf(sender: string, key: string): SenderStream | null {
  return useAdx.getState().senders.find((x) => x.packageName === sender)?.streams.find((s) => s.key === key) || null;
}
export function subLabel(stream: StreamLike | null, sub: string | undefined): string {
  return stream?.subs?.find((s) => s.key === sub)?.label || sub || stream?.name || t('common.drink');
}

/** The mapping for (sender, stream, sub): the user's choice, else the guess. */
export function mappingFor(sender: string, streamKey: string, sub: string | undefined): st.AdxMapping {
  const chosen = st.adxMap(sender, streamKey, sub);
  if (chosen) return chosen;
  const stream: StreamLike = streamOf(sender, streamKey) || { key: streamKey, subs: [] };
  const def = stream.subs?.find((s) => s.key === sub)?.attrs || {};
  return guess(stream, sub, subLabel(stream, sub), def);
}

let sendersJson = '';
async function refreshSenders(): Promise<void> {
  const list = (await need().senders()).senders || [];
  const json = JSON.stringify(list);
  if (json === sendersJson) return;
  sendersJson = json;
  useAdx.setState({ senders: list });
}

/* ------------------------------------------------------------------ inbox → entries */
let running: Promise<void> | null = null;
let again = false;
let onApplied: (n: number) => void = () => {};

/** Applies everything waiting in the inbox; overlapping calls collapse into one more run. */
export function pull(): Promise<void> {
  if (!Adx) return Promise.resolve();
  if (running) { again = true; return running; }
  const adx = Adx;
  running = (async () => {
    try {
      await refreshSenders();
      for (;;) {
        const { ops } = await adx.pending();
        const lastOp = ops[ops.length - 1];
        if (!lastOp) break;
        const n = st.applyAdx(ops, (op) => {
          const m = mappingFor(op.sender, op.stream, op.sub);
          // A quantity in ml or l carries the amount itself, a counter how many units.
          const stream = streamOf(op.sender, op.stream);
          const factor = stream?.kind === 'quantity' ? ({ ml: 1, l: 1000 } as Record<string, number>)[stream.unit || ''] : undefined;
          return factor && typeof op.value === 'number' ? { ...m, total: Math.round(op.value * factor) } : m;
        });
        await adx.ack({ seq: lastOp.seq });
        if (n) onApplied(n);
        if (ops.length < 500) break;
      }
    } catch (e) {
      console.warn('ADX pull failed', e);
    } finally {
      running = null;
      if (again) { again = false; void pull(); }
    }
  })();
  return running;
}

export async function revoke(packageName: string): Promise<void> {
  await need().revoke({ packageName });
  await refreshSenders();
}

/* ------------------------------------------------------------------ sending */
const VOLUME = 'drinks.volume';
const HYDRATION = 'drinks.hydration';
// Names and labels go out in the active language; a language change re-describes the streams (flush).
const VIA_KEY = 'schlabber.via';
const via = (): AttrSpec => ({ key: VIA_KEY, label: t('adx.via'), type: 'string' });

/** Apps known to take Schlabber's data, suggested with a Play link while none is installed. */
export const KNOWN_RECEIVERS = [{ packageName: 'de.steppicrew.kladde', label: 'Kladde', aboutKey: 'adx.kladdeAbout' }];

/** The drinks with an entry, plus the quick list, sorted by id. */
function subDrinks(): st.Drink[] {
  const ids = new Set([...st.state().drinks.quick, ...st.state().entries.map((e) => e.d)]);
  return [...ids].map((id) => st.drink(id)).filter((d): d is st.Drink => !!d)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * A drink as a sub, named as Schlabber names it. On the volume stream it also carries its defaults (the
 * usual glass, including the user's edit, and its % vol, 0 when non-alcoholic): a receiver like Kladde
 * then counts the drink as described and asks nothing about it. An entry's own attrs still win.
 */
function sub(d: st.Drink, withDefaults: boolean): SubSpec {
  const base = { key: d.id.slice(0, 64), label: d.name.slice(0, 64) };
  return withDefaults ? { ...base, attrs: { 'intake.volume_ml': d.ml, 'intake.abv_pct': d.abv ?? 0 } } : base;
}

function streams(): StreamSpec[] {
  const list = subDrinks();
  return [
    { key: VOLUME, name: t('adx.stream.volume'), kind: 'quantity', unit: 'ml', subs: list.map((d) => sub(d, true)), attrs: ['intake.volume_ml', 'intake.abv_pct', via()] },
    { key: HYDRATION, name: t('adx.stream.hydration'), kind: 'quantity', unit: 'ml', subs: list.map((d) => sub(d, false)), attrs: [via()] },
  ];
}

/** One entry change as ops for both streams. Hydration below zero (strong spirits) is sent as 0. */
function opsFor({ op, e }: st.Change): OutOp[] {
  if (op === 'delete') return [VOLUME, HYDRATION].map((stream) => ({ op, stream, id: e.id, rev: e.r }));
  const from: Record<string, AttrValue> = e.src ? { [VIA_KEY]: e.src.a } : {};
  const abv = st.drink(e.d)?.abv;
  const base = { op, id: e.id, rev: e.r, at: e.t, sub: e.d.slice(0, 64) };
  return [
    { ...base, stream: VOLUME, value: e.ml, attrs: { 'intake.volume_ml': e.ml, ...(abv && abv > 0 ? { 'intake.abv_pct': abv } : {}), ...from } },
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
const describedNow = (): string => JSON.stringify(streams());
function rememberDescribed(json: string): void { describedJson = json; try { localStorage.setItem(DESC_KEY, json); } catch { /* private mode */ } }

/** Hands every pending change to the native outbox; a changed description goes out first. */
function flush(): void {
  const adx = need();
  const ops = st.takeChanges('adx').flatMap(opsFor);
  const json = describedNow();
  if (json !== describedJson) {
    if (describedJson) streams().forEach((stream) => adx.describe({ stream }).catch((e: unknown) => console.warn('ADX describe failed', e)));
    rememberDescribed(json);
  }
  if (ops.length) adx.enqueue({ ops }).catch((e: unknown) => console.warn('ADX enqueue failed', e));
}

/** Reloads receivers and targets; the settings re-render when something changed. */
export async function refreshTargets(): Promise<void> {
  if (!Adx) return;
  const [targets, receivers] = await Promise.all([Adx.targets().then((r) => r.targets), Adx.receivers().then((r) => r.receivers)]);
  const now = useAdx.getState();
  if (JSON.stringify([targets, receivers]) !== JSON.stringify([now.targets, now.receivers])) useAdx.setState({ targets, receivers });
}

/** Schlabber itself in any variant (store, debug): never a target of its own drinks. */
export const isSelf = (pkg: string): boolean => pkg.startsWith('de.steppicrew.schlabber');

/** Installed apps that can receive Schlabber's entries and aren't connected: the home screen suggests them,
 *  except those the user said never to ask about again. */
export function unconnectedReceivers(a: AdxStore = useAdx.getState(), never: readonly string[] = st.state().settings.adxNever): Receiver[] {
  const active = new Set(a.targets.filter((x) => x.state !== 'DISCONNECTED' && x.state !== 'REVOKED').map((x) => x.packageName));
  return a.receivers.filter((r) => r.supported && !active.has(r.packageName) && !never.includes(r.packageName) && !isSelf(r.packageName));
}

/** A short fingerprint of a set of apps: another app brings a dismissed suggestion back at once. */
function appsKey(apps: { packageName: string }[]): string {
  let h = 5381;
  for (const c of apps.map((x) => x.packageName).sort().join('|')) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

/** How long a dismissed suggestion to connect an app stays away. */
const OFFER_PAUSE_DAYS = 30;
/** What settings.dismissed.adxoffer stores when ✕ is tapped: the apps and the day ("key.YYYYMMDD", ≤ 20 chars). */
export const offerDismissed = (apps: { packageName: string }[], today: string): string => `${appsKey(apps)}.${today.replaceAll('-', '')}`;
/** Whether to suggest connecting these apps today, given what was stored when it was last dismissed. */
export function offerDue(dismissed: string | undefined, apps: { packageName: string }[], today: string): boolean {
  const m = dismissed?.match(/^(\w+)\.(\d{4})(\d{2})(\d{2})$/);
  if (!m || m[1] !== appsKey(apps)) return true;
  return st.addDays(`${m[2]}-${m[3]}-${m[4]}`, OFFER_PAUSE_DAYS) <= today;
}

/** Opens the receiver's approval screen; resolves with its answer. */
export async function connect(target: string): Promise<Target> {
  const status = await need().connect({ target, appLabel: 'Schlabber', streams: streams() });
  await refreshTargets();
  return status;
}

/** Sends all earlier entries to one connected app, on the user's request; resolves with how many ops. */
export async function backfill(target: string): Promise<number> {
  const adx = need();
  for (const stream of streams()) await adx.describe({ stream });
  const ops = st.state().entries.flatMap((e) => opsFor({ op: 'upsert', e }));
  let queued = 0;
  for (let i = 0; i < ops.length; i += 500) queued += (await adx.backfill({ target, ops: ops.slice(i, i + 500) })).queued;
  await refreshTargets();
  return queued;
}

export async function stopSending(target: string): Promise<void> {
  await need().disconnect({ target });
  await refreshTargets();
}

export async function sendNow(target: string): Promise<void> {
  await need().sendNow({ target });
  await refreshTargets();
}

/** Starts listening: on start, on every arrival and whenever the app comes back. */
export function startAdx(applied: (n: number) => void): void {
  if (!isNative() || !Adx) return;
  onApplied = applied;
  try { describedJson = localStorage.getItem(DESC_KEY) || ''; } catch { /* private mode */ }
  if (!describedJson) rememberDescribed(describedNow());   // first start: nothing was described yet
  st.recordChanges('adx');
  st.onChange(flush);
  flush();   // describes again if names changed since the last start (e.g. the system language)
  void Adx.addListener('inbox', () => { void pull(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { void pull(); refreshTargets().catch(() => {}); } });
  void pull();
  refreshTargets().catch(() => {});
}
