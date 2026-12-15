// Reminders in the Android app: scheduled on the phone with local notifications, no server, no network.
// Same rule as the web version's server (netlify/lib/push-core.mjs due()): from `from` o'clock every
// `every` minutes up to `to` o'clock, and none for the rest of a day once its goal is reached.
// Notifications are planned HORIZON days ahead and replanned whenever the app's data changes, so
// today's text knows how much is left. A phone left alone longer than that stops reminding.
import * as st from './store.js';
import { plugin } from './native.js';

const LN = plugin('LocalNotifications');
const HORIZON = 14;
const BASE_ID = 1000;          // ids BASE_ID + day * 100 + slot; the test uses TEST_ID
const TEST_ID = 999;
const CHANNEL = 'erinnerung';

const TITLES = ['Zeit für einen Schluck 💧', 'Schlabber-Pause! 💦', 'Deine Katze hat Durst 🐱', 'Kurze Trinkpause 🥤'];
const GENERIC = 'Ein Glas Wasser wäre jetzt super 🐾';

function title(n, name) {
  const t = TITLES[n % TITLES.length];
  if (!name) return t;
  return t.startsWith('Schlabber') ? `${name}, ${t}` : `${name}, ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

function todayText() {
  const t = st.today();
  const left = Math.round(st.goalOn(t) - st.totalOn(t));
  if (left <= 0) return null;
  return st.totalOn(t) > 0 ? `Noch ${left.toLocaleString('de-DE')} ml bis zu deinem Ziel 🐾`
    : `Heute noch nichts getrunken – ${left.toLocaleString('de-DE')} ml warten 🐾`;
}

/** Every reminder from now on for HORIZON days, as LocalNotifications wants them. */
function plan(p) {
  const name = st.state().profile?.name || '';
  const today = todayText();
  const goalDone = st.reached(st.today());
  const now = Date.now();
  const out = [];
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
        body: day === 0 && today ? today : GENERIC,
        channelId: CHANNEL,
        smallIcon: 'ic_stat_schlabber',
        schedule: { at, allowWhileIdle: true },
      });
    }
  }
  return out;
}

async function cancelAll() {
  const { notifications } = await LN.getPending();
  if (notifications.length) await LN.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
}

let channelMade = false;
async function channel() {
  if (channelMade) return;
  await LN.createChannel({ id: CHANNEL, name: 'Erinnerungen', description: 'Ans Trinken erinnern', importance: 4 });
  channelMade = true;
}

/** Always 'ok': the permission is asked when reminders are switched on. */
export const pushState = () => 'ok';

export async function enable() {
  let { display } = await LN.checkPermissions();
  if (display !== 'granted') ({ display } = await LN.requestPermissions());
  if (display !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt. Ändern: Android-Einstellungen → Apps → Schlabber → Mitteilungen.');
  const p = st.state().settings.push;
  st.setPush({ on: true, id: p.id || st.newDeviceId(), sent: '' });
  await sync(true);
}

export async function disable() {
  st.setPush({ on: false, sent: '' });
  await cancelAll();
}

export async function sendTest() {
  await channel();
  await LN.schedule({ notifications: [{
    id: TEST_ID, title: title(0, st.state().profile?.name || ''), body: todayText() || 'Ziel schon geschafft – ein Schlückchen geht immer 💧',
    channelId: CHANNEL, smallIcon: 'ic_stat_schlabber',   // no schedule: shown right away, not after an inexact alarm
  }] });
}

let running = null;
let again = false;
/** Replans when anything that shapes the reminders changed; overlapping calls collapse into one more run. */
export async function sync(force = false) {
  const p = st.state().settings.push;
  if (!p.on) return;
  const t = st.today();
  const sig = `${t}|${todayText() || 'done'}|${p.from}|${p.to}|${p.every}|${st.state().profile?.name || ''}`;
  if (!force && p.sent === sig) return;
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      await channel();
      await cancelAll();
      const list = plan(p);
      if (list.length) await LN.schedule({ notifications: list });
      st.setPush({ sent: sig });
    } finally {
      running = null;
      if (again) { again = false; sync(true).catch(() => {}); }
    }
  })();
  return running;
}

/** The web version's service-worker snapshot has no use here. */
export async function snapshot() {}
