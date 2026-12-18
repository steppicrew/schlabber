// Reminders in the Android app: scheduled on the phone, no server, no network. Same rule as the web
// version's server (netlify/lib/push-core.mjs due()): from `from` o'clock every `every` minutes up to
// `to` o'clock, and none for the rest of a day once its goal is reached. On the phone also none while
// the day is ahead of schedule (Reminders.behind()); the web server knows no amounts.
// The native Remind plugin (android/.../remind/Reminders.java) keeps only the next reminder scheduled
// and writes its text when it fires, from the state handed over here after every change. Texts fixed
// in advance went stale when a battery saver held a reminder back until after the next drink.
import * as st from './store.ts';
import { plugin } from './native.ts';
import { num, t as tr } from './i18n/index.ts';

type Permission = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
/** The part of @capacitor/local-notifications still in use: the permission, and clearing the reminders
 *  that versions up to 1.0.8 planned with it. */
interface LocalNotifications {
  getPending(): Promise<{ notifications: { id: number }[] }>;
  cancel(o: { notifications: { id: number }[] }): Promise<void>;
  checkPermissions(): Promise<{ display: Permission }>;
  requestPermissions(): Promise<{ display: Permission }>;
}
interface RemindState {
  from: number; to: number; every: number; dayStart: number;
  day: string; reached: boolean; total: number; goal: number; today: string; generic: string; titles: string[];
  channel: string; channelDesc: string;
}
export interface PowerState { maker: string; optimized: boolean; restricted: boolean }
interface Remind {
  set(o: RemindState): Promise<void>;
  off(): Promise<void>;
  test(o: { title: string; body: string }): Promise<void>;
  power(): Promise<PowerState>;
  openSettings(): Promise<void>;
}

const LN = plugin<LocalNotifications>('LocalNotifications');
const RM = plugin<Remind>('Remind');
const TITLES = ['remind.title1', 'remind.title2', 'remind.title3', 'remind.title4'];

function title(n: number, name: string): string {
  const t = tr(TITLES[n % TITLES.length]!);
  if (!name) return t;
  return t.startsWith('Schlabber') ? `${name}, ${t}` : `${name}, ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

function todayText(): string | null {
  const t = st.today();
  const left = Math.round(st.goalOn(t) - st.totalOn(t));
  if (left <= 0) return null;
  return tr(st.totalOn(t) > 0 ? 'remind.left' : 'remind.nothing', { ml: num(left) });
}

function current(p: st.PushSettings): RemindState {
  const name = st.state().profile?.name || '';
  const today = todayText();
  const day = st.today();
  return {
    from: p.from, to: p.to, every: p.every, dayStart: st.state().settings.dayStart,
    day, reached: today === null, total: Math.round(st.totalOn(day)), goal: Math.round(st.goalOn(day)), today: today ?? '', generic: tr('remind.generic'),
    titles: TITLES.map((_, i) => title(i, name)), channel: tr('remind.channel'), channelDesc: tr('remind.channelDesc'),
  };
}

function rm(): Remind {
  if (!RM) throw new Error(tr('errors.noNotif'));
  return RM;
}

function ln(): LocalNotifications {
  if (!LN) throw new Error(tr('errors.noNotif'));
  return LN;
}

let cleared = false;
/** Once per start: the reminders older versions planned ahead, and an alarm left behind while the
 *  reminders are off (a restored backup turns them off without asking the phone). */
async function clearOld(on: boolean): Promise<void> {
  if (cleared) return;
  cleared = true;
  const { notifications } = await ln().getPending();
  if (notifications.length) await ln().cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
  if (!on) await rm().off();
}

/** Always 'ok': the permission is asked when reminders are switched on. */
export const pushState = (): 'ok' => 'ok';

export async function enable(): Promise<void> {
  let { display } = await ln().checkPermissions();
  if (display !== 'granted') ({ display } = await ln().requestPermissions());
  if (display !== 'granted') throw new Error(tr('errors.notAllowedNative'));
  const p = st.state().settings.push;
  st.setPush({ on: true, id: p.id || st.newDeviceId(), sent: '' });
  await sync(true);
}

export async function disable(): Promise<void> {
  st.setPush({ on: false, sent: '' });
  await rm().off();
}

export async function sendTest(): Promise<void> {
  await rm().test({ title: title(0, st.state().profile?.name || ''), body: todayText() || tr('remind.done') });
}

/** Whether battery saving may hold the reminders back; null in the browser. */
export const power = async (): Promise<PowerState | null> => (RM ? RM.power() : null);
export const openAppSettings = async (): Promise<void> => rm().openSettings();

/** A short fingerprint: settings.push.sent keeps at most 60 characters, a full state is longer. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}.${h.toString(36)}`;
}

let running: Promise<void> | null = null;
let again = false;
/** Hands the current state to the phone when anything the reminder says or when it comes changed;
 *  overlapping calls collapse into one more run. */
export async function sync(force = false): Promise<void> {
  const p = st.state().settings.push;
  if (!p.on) { await clearOld(false).catch(() => {}); return; }
  const s = current(p);
  const sig = hash(JSON.stringify(s));
  if (!force && p.sent === sig) return;
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      await clearOld(true);
      await rm().set(s);
      st.setPush({ sent: sig });
    } finally {
      running = null;
      if (again) { again = false; sync(true).catch(() => {}); }
    }
  })();
  return running;
}

/** The web version's service-worker snapshot has no use here. */
export async function snapshot(): Promise<void> {}
