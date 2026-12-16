// Schlabber Pro (Android app only): one purchase through Play Billing unlocks the exports and every
// later Pro feature. Play keeps the purchase with the Google account and the native plugin
// (android/…/pro/ProPlugin.java) asks it on every start; the last answer is remembered here so Pro
// also works while Play can't be asked (no backup carries it: a new phone gets it from Play).
// The web version has no Play Billing: there the Pro features are simply available.
import { create } from 'zustand';
import { isNative, plugin } from './native.ts';

interface ProPlugin {
  status(): Promise<{ available: boolean; owned: boolean; pending: boolean; price: string | null }>;
  buy(): Promise<{ status: 'purchased' | 'pending' | 'cancelled' | 'error' }>;
  print(o: { name: string }): Promise<void>;
}

const Pro = plugin<ProPlugin>('Pro');
const KEY = 'schlabber-pro';

const remembered = (): boolean => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = (owned: boolean): void => { try { if (owned) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

export interface ProState {
  /** Pro features usable now: bought, or the web version */
  unlocked: boolean;
  /** the purchase can be offered (Play Billing answered and knows the product) */
  available: boolean;
  /** paid in a way Play confirms later (cash, bank transfer) */
  pending: boolean;
  /** Play's localized price, e.g. "1,99 €" */
  price: string | null;
  /** Play has answered at least once since the start (it can take seconds when Billing is missing) */
  checked: boolean;
  busy: boolean;
}

export const usePro = create<ProState>()(() => ({ unlocked: !isNative() || remembered(), available: false, pending: false, price: null, checked: !isNative(), busy: false }));

/** Asks Play what is owned; on start, when the app comes back, and for "restore purchase". */
export async function refresh(): Promise<void> {
  if (!Pro) return;
  try {
    const s = await Pro.status();
    // Play answering "not owned" only counts when it knows the product: without Play (or offline at the
    // very first start) the remembered purchase stays
    if (s.available || s.owned) remember(s.owned);
    usePro.setState({ unlocked: s.owned || (!s.available && remembered()), available: s.available, pending: s.pending, price: s.price, checked: true });
  } catch { usePro.setState({ checked: true }); }
}

/** Runs Play's purchase dialog; resolves with how it ended. */
export async function buy(): Promise<'purchased' | 'pending' | 'cancelled' | 'error'> {
  if (!Pro) return 'error';
  usePro.setState({ busy: true });
  try {
    const r = await Pro.buy();
    if (r.status === 'purchased') { remember(true); usePro.setState({ unlocked: true }); }
    if (r.status === 'pending') usePro.setState({ pending: true });
    return r.status;
  } catch { return 'error'; }
  finally { usePro.setState({ busy: false }); }
}

/** The page's print layout to Android's print dialog ("Save as PDF"), or the browser's. */
export async function print(name: string): Promise<void> {
  if (isNative() && Pro) await Pro.print({ name });
  else window.print();
}

/** Called once at start in the Android app. */
export function startPro(): void {
  if (!Pro) return;
  void refresh();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
}
