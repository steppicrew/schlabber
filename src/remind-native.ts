// Reminders in the Android app: scheduled on the phone with local notifications, no server, no network.
// Same rule as the web version's server (netlify/lib/push-core.mjs due()): from `from` o'clock every
// `every` minutes up to `to` o'clock, and none for the rest of a day once its goal is reached.
// Notifications are planned HORIZON days ahead and replanned whenever the app's data changes, so
// today's text knows how much is left. A phone left alone longer than that stops reminding.
import * as st from './store.ts';
import { plugin } from './native.ts';
import { locale, num, t as tr } from './i18n/index.ts';

interface Notification {
  id: number; title: string; body: string; channelId: string; smallIcon: string;
  schedule?: { at: Date; allowWhileIdle: boolean };
}
type Permission = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
/** The part of @capacitor/local-notifications the app uses. */
interface LocalNotifications {
  getPending(): Promise<{ notifications: { id: number }[] }>;
  cancel(o: { notifications: { id: number }[] }): Promise<void>;
  schedule(o: { notifications: Notification[] }): Promise<unknown>;
  createChannel(o: { id: string; name: string; description: string; importance: number }): Promise<void>;
  checkPermissions(): Promise<{ display: Permission }>;
  requestPermissions(): Promise<{ display: Permission }>;
}

const LN = plugin<LocalNotifications>('LocalNotifications');
const HORIZON = 14;
const BASE_ID = 1000;          // ids BASE_ID + day * 100 + slot; the test uses TEST_ID
const TEST_ID = 999;
const CHANNEL = 'erinnerung';

// Texts in the active language at planning time; a language change replans (locale is in sync's sig).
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

/** Every reminder from now on for HORIZON days, as LocalNotifications wants them. */
function plan(p: st.PushSettings): Notification[] {
  const name = st.state().profile?.name || '';
  const today = todayText();
  const goalDone = st.reached(st.today());
  const now = Date.now();
  const out: Notification[] = [];
  for (let day = 0; day < HORIZON; day++) {
    // Calendar days; a reminder before "Neuer Tag beginnt um" still says the generic text.
    const base = new Date(); base.setHours(0, 0, 0, 0); base.setDate(base.getDate() + day);
    let slot = 0;
    for (let min = p.from * 60; min <= p.to * 60; min += p.every, slot++) {
      const at = new Date(base); at.setMinutes(min);
      if (at.getTime() <= now + 60000) continue;
      if (day === 0 && goalDone) continue;
      out.push({
        id: BASE_ID + day * 100 + slot,
        title: title(day + slot, name),
        body: day === 0 && today ? today : tr('remind.generic'),
        channelId: CHANNEL,
        smallIcon: 'ic_stat_schlabber',
        schedule: { at, allowWhileIdle: true },
      });
    }
  }
  return out;
}

function ln(): LocalNotifications {
  if (!LN) throw new Error(tr('errors.noNotif'));
  return LN;
}

async function cancelAll(): Promise<void> {
  const { notifications } = await ln().getPending();
  if (notifications.length) await ln().cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
}

let channelLang = '';
/** Creates the channel, or renames it after a language change (Android keeps the user's settings). */
async function channel(): Promise<void> {
  if (channelLang === locale()) return;
  await ln().createChannel({ id: CHANNEL, name: tr('remind.channel'), description: tr('remind.channelDesc'), importance: 4 });
  channelLang = locale();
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
  await cancelAll();
}

export async function sendTest(): Promise<void> {
  await channel();
  await ln().schedule({ notifications: [{
    id: TEST_ID, title: title(0, st.state().profile?.name || ''), body: todayText() || tr('remind.done'),
    channelId: CHANNEL, smallIcon: 'ic_stat_schlabber',   // no schedule: shown right away, not after an inexact alarm
  }] });
}

let running: Promise<void> | null = null;
let again = false;
/** Replans when anything that shapes the reminders changed; overlapping calls collapse into one more run. */
export async function sync(force = false): Promise<void> {
  const p = st.state().settings.push;
  if (!p.on) return;
  const t = st.today();
  const sig = `${t}|${todayText() || 'done'}|${p.from}|${p.to}|${p.every}|${st.state().profile?.name || ''}|${locale()}`;
  if (!force && p.sent === sig) return;
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      await channel();
      await cancelAll();
      const list = plan(p);
      if (list.length) await ln().schedule({ notifications: list });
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
