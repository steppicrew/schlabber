// UI state that outlives a single component: the current view, the history view's position, the open
// bottom sheet and the toast. The app's data is in store.ts.
import type { ReactElement } from 'react';
import { create } from 'zustand';
import { today } from './store.ts';
import type { Report } from './lib/export.ts';

export type View = 'home' | 'history' | 'drinks' | 'animals' | 'settings';
export type ChartMode = 'tage' | 'wochen' | 'monate';
export interface ToastAction { label: string; fn: () => void }

interface Sheet {
  id: number;
  content: ReactElement;
  onClose?: () => void;
  /** playing the slide-out; removed when it ends */
  closing: boolean;
}
interface Toast { id: number; text: string; action: ToastAction | null; ms: number }

interface UiStore {
  view: View;
  /** the views to return to, oldest first: back (the arrow or Android's back button) pops one */
  trail: View[];
  /** History view: shown month (first day), selected day, chart mode and how far back the chart is paged. */
  month: string;
  sel: string;
  mode: ChartMode;
  off: number;
  sheet: Sheet | null;
  toast: Toast | null;
  /** the current day key, refreshed at midnight and when the app comes back */
  day: string;
  /** Home screen: show the change saved as data rev `rev` only after `ms` (a drop falls first). */
  homeHold: { rev: number; ms: number };
  /** the step of the home screen tour being shown, or null */
  tour: number | null;
  /** the PDF report laid out for printing (shown only in print), or null */
  report: Report | null;
}

export const useUi = create<UiStore>()(() => ({
  view: 'home', trail: [], month: '', sel: '', mode: 'tage', off: 0, sheet: null, toast: null, day: '', homeHold: { rev: -1, ms: 0 }, tour: null, report: null,
}));

let ids = 0;

/** Switches view; opening the history starts at today. An open sheet closes at once.
 *  Home clears the trail; any other view remembers where it was opened from. */
export function go(view: View): void {
  closeSheet(true);
  const { view: from, trail } = useUi.getState();
  const next = view === 'home' ? [] : view === from ? trail : [...trail.filter((v) => v !== view), from];
  if (view === 'history') {
    const t = today();
    useUi.setState({ view, trail: next, sel: t, month: t.slice(0, 7) + '-01', off: 0 });
  } else useUi.setState({ view, trail: next });
}

/** One step back to the view this one was opened from (home if none). */
export function goBack(): void {
  const { trail } = useUi.getState();
  closeSheet(true);
  useUi.setState({ view: trail.at(-1) ?? 'home', trail: trail.slice(0, -1) });
}

/** Something on screen that takes the back button before the views do (the tour, an onboarding step).
 *  It returns true when it handled the press. The newest one is asked first. */
type BackHandler = () => boolean;
const backHandlers: BackHandler[] = [];
export function onBack(fn: BackHandler): () => void {
  backHandlers.push(fn);
  return () => { const i = backHandlers.indexOf(fn); if (i >= 0) backHandlers.splice(i, 1); };
}

/** Android's back button: closes what is on top; false when there is nothing left (the app goes away). */
export function back(): boolean {
  for (let i = backHandlers.length - 1; i >= 0; i--) if (backHandlers[i]!()) return true;
  if (useUi.getState().sheet) { closeSheet(); return true; }
  if (useUi.getState().view !== 'home') { goBack(); return true; }
  return false;
}

/** Opens a bottom sheet with the given content; an open one is replaced at once. */
export function openSheet(content: ReactElement, opts: { onClose?: () => void } = {}): void {
  closeSheet(true);
  useUi.setState({ sheet: { id: ++ids, content, onClose: opts.onClose, closing: false } });
}

/** Closes the sheet: slides out, or at once with instant. */
export function closeSheet(instant = false): void {
  const s = useUi.getState().sheet;
  if (!s || s.closing) return;
  if (instant) useUi.setState({ sheet: null });
  else {
    useUi.setState({ sheet: { ...s, closing: true } });
    setTimeout(() => { if (useUi.getState().sheet?.id === s.id) useUi.setState({ sheet: null }); }, 330);
  }
  s.onClose?.();
}

export function toast(text: string, action: ToastAction | null = null, ms = 3800): void {
  useUi.setState({ toast: { id: ++ids, text, action, ms } });
}
