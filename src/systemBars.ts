// The Android status and navigation bars (the app runs edge to edge under them). The native side
// reports their sizes, which feed --sat/--sab/--sal/--sar next to env(safe-area-inset-*) (older WebViews report
// 0 there), and sets their icons dark on the light theme and light on the dark one.
import { plugin, type Listener } from './native.ts';

interface Insets { top: number; bottom: number; left: number; right: number }
interface SystemBarsPlugin {
  addListener(event: 'insets', fn: (i: Insets) => void): Promise<Listener>;
  refresh(): Promise<void>;
  setStyle(opts: { dark: boolean }): Promise<void>;
}

export function startSystemBars(): void {
  const bars = plugin<SystemBarsPlugin>('SystemBars');
  if (!bars) return;
  // The app is not zoomable (a zoomed page slid under the status bar); the web version stays zoomable.
  const viewport = document.querySelector('meta[name="viewport"]');
  if (viewport) viewport.setAttribute('content', `${viewport.getAttribute('content') ?? ''}, maximum-scale=1, user-scalable=no`);
  const root = document.documentElement.style;
  void bars.addListener('insets', (i) => {
    root.setProperty('--inset-top', `${i.top}px`);
    root.setProperty('--inset-bottom', `${i.bottom}px`);
    // The keyboard is part of the bottom inset and the WebView no longer scrolls a field into view itself.
    const field = document.activeElement;
    if (i.bottom > 100 && (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) {
      requestAnimationFrame(() => field.scrollIntoView({ block: 'nearest' }));
    }
    root.setProperty('--inset-left', `${i.left}px`);
    root.setProperty('--inset-right', `${i.right}px`);
  });
  bars.refresh().catch(() => {});

  // The page follows the phone's dark mode (or data-theme, if set): the icons follow the page.
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const style = (): void => {
    const forced = document.documentElement.dataset.theme;
    bars.setStyle({ dark: forced ? forced === 'dark' : dark.matches }).catch(() => {});
  };
  style();
  dark.addEventListener('change', style);
}
