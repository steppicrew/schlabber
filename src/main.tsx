import { createRoot } from 'react-dom/client';
import './styles/app.scss';
import * as st from './store.ts';
import * as push from './push.ts';
import * as adx from './adx.ts';
import * as health from './health.ts';
import { startPro } from './pro.ts';
import { startSystemBars } from './systemBars.ts';
import { isNative, plugin, type Listener } from './native.ts';
import { t } from './i18n/index.ts';
import { back, toast, useUi } from './ui.ts';
import { App } from './App.tsx';

startSystemBars();   // Android: keep the page clear of the status and navigation bars
st.load();
st.followAge();   // a birthday since the last start may move the recommended goal
useUi.setState({ day: st.today() });

// Reminders: keep the local snapshot fresh and tell the server when today's goal is reached.
const pushTick = (): void => { void push.snapshot(); push.sync().catch(() => {}); };
st.onChange(pushTick);

createRoot(document.getElementById('app')!).render(<App />);
pushTick();

// Drinks from other apps (Android app only); they arrive without the count-up (saved quietly).
adx.startAdx(() => {});
// Hydration to Health Connect (Android app only, if switched on in the settings).
health.startHealth();
// Schlabber Pro: what Play says was bought (Android app only).
startPro();

// Android's back button: closes the sheet or tour, returns to the previous view, and only on the home
// screen puts the app away. A backButton listener replaces Capacitor's default (close the app).
interface AppPlugin {
  addListener(event: 'backButton', fn: () => void): Promise<Listener>;
  minimizeApp(): Promise<void>;
}
const app = plugin<AppPlugin>('App');
void app?.addListener('backButton', () => { if (!back()) void app.minimizeApp(); });

// A new day at midnight or when coming back to the app: the home screen jumps to the new day.
const tick = (): void => {
  const d = st.today();
  if (d !== useUi.getState().day) { st.useData.setState({ fx: 'quiet' }); st.followAge(); useUi.setState({ day: d }); }
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); pushTick(); } });
setInterval(tick, 60000);

// Service worker: offline + update hint.
// Also on localhost:8766 = dev/serve.py --dist, to test the offline mode locally.
// Not in the Android app: its files ship inside the APK, an update is a new APK.
if (!isNative() && 'serviceWorker' in navigator && (location.protocol === 'https:' || (location.hostname === 'localhost' && location.port === '8766'))) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const ask = (w: ServiceWorker): void => toast(t('update.available'), { label: t('update.reload'), fn: () => w.postMessage('skip') }, 15000);
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}
