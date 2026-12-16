// The guided tour over the home screen: a spotlight on one control at a time and a bubble explaining it.
// It starts once by itself (settings.dismissed.tour, so it travels with backups) and again from the
// settings. Positions are set through the element's CSSOM style, which the strict CSP allows.
import { useCallback, useEffect, useLayoutEffect, useRef, type JSX } from 'react';
import clsx from 'clsx';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { isNative } from '../native.ts';
import { onBack, useUi } from '../ui.ts';

export const TOUR_DONE = '1';

interface Step {
  /** i18n key prefix: `${key}.t` is the title, `${key}.b` the text */
  key: string;
  /** what to light up; none = a centred bubble */
  target?: string;
}

/** The steps in order. The settings step has an Android variant that names other apps and Health Connect. */
export function tourSteps(native: boolean): Step[] {
  return [
    { key: 'tour.hello' },
    { key: 'tour.cat', target: '#stage' },
    { key: 'tour.quick', target: '#quick .qd:not(.more)' },
    { key: 'tour.all', target: '#quick-more' },
    { key: 'tour.streak', target: '#streak' },
    { key: 'tour.history', target: '#nav-history' },
    { key: native ? 'tour.settingsApp' : 'tour.settings', target: '#nav-settings' },
    { key: 'tour.done' },
  ];
}

export const startTour = (): void => useUi.setState({ tour: 0 });

/** Show the tour once by itself, when nothing else is open. */
export function useAutoTour(): void {
  const seen = st.useData((s) => s.data.settings.dismissed.tour === TOUR_DONE);
  const busy = useUi((s) => s.sheet !== null || s.tour !== null);
  useEffect(() => {
    if (seen || busy) return;
    const timer = setTimeout(startTour, 900);   // after the cat has filled up
    return () => clearTimeout(timer);
  }, [seen, busy]);
}

const PAD = 8;   // room around the lit-up control

/** The sizes of the status bar, Android's navigation bar and a camera cutout in px, as the CSS sees them (--sat/--sab
 *  combine env(safe-area-inset-*) with the insets the SystemBars plugin reports), measured on a probe. */
function barInsets(): { top: number; bottom: number; left: number; right: number } {
  const probe = document.createElement('div');
  probe.className = 'bar-probe';
  document.body.appendChild(probe);
  const r = probe.getBoundingClientRect();
  probe.remove();
  return { top: r.top, bottom: window.innerHeight - r.bottom, left: r.left, right: window.innerWidth - r.right };
}

export function Tour(): JSX.Element | null {
  const index = useUi((s) => s.tour);
  const steps = tourSteps(isNative());
  const hole = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  const end = useCallback((): void => {
    st.dismiss('tour', TOUR_DONE);
    useUi.setState({ tour: null });
    document.getElementById('quick')?.scrollTo({ left: 0, top: 0, behavior: 'smooth' });   // back to the newest drinks
  }, []);
  const goTo = useCallback((i: number): void => {
    if (i >= steps.length) end();
    else useUi.setState({ tour: Math.max(0, i) });
  }, [steps.length, end]);

  const step = index === null ? null : steps[index] ?? null;
  const el = step?.target ? document.querySelector<HTMLElement>(step.target) : null;

  const place = useCallback((): void => {
    const h = hole.current;
    const b = bubble.current;
    if (!h || !b) return;
    // a control off screen (e.g. "all drinks" at the end of the scrolling drink bar) is scrolled into view first
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const r = el?.getBoundingClientRect();
    if (!r || r.width === 0) {
      h.style.setProperty('display', 'none');
      for (const k of ['top', 'bottom', 'left', 'right']) b.style.removeProperty(k);
      b.classList.remove('side');
      return;
    }
    h.style.removeProperty('display');
    h.style.setProperty('left', `${r.left - PAD}px`);
    h.style.setProperty('top', `${r.top - PAD}px`);
    h.style.setProperty('width', `${r.width + 2 * PAD}px`);
    h.style.setProperty('height', `${r.height + 2 * PAD}px`);
    // the room between the system bars (status bar, Android's navigation buttons), not the whole screen
    const bars = barInsets();
    const gap = PAD + 12;
    const edge = 16;
    // landscape: beside the control if there is room (the cat on the left, the drink bar on the right)
    const roomLeft = r.left - bars.left - gap - edge;
    const roomRight = window.innerWidth - bars.right - r.right - gap - edge;
    const side = window.innerWidth > window.innerHeight && Math.max(roomLeft, roomRight) >= 320 ? (roomRight >= roomLeft ? 'right' : 'left') : null;
    b.classList.toggle('side', side !== null);
    if (side) {
      b.style.setProperty('left', side === 'right' ? `${r.right + gap}px` : `${bars.left + edge}px`);
      b.style.setProperty('right', side === 'left' ? `${window.innerWidth - r.left + gap}px` : `${bars.right + edge}px`);
      b.classList.remove('below', 'above');
      const h = b.offsetHeight;   // measured at its new width
      const top = Math.min(Math.max(r.top + r.height / 2 - h / 2, bars.top + edge), window.innerHeight - bars.bottom - edge - h);
      b.style.setProperty('top', `${Math.max(bars.top + edge, top)}px`);
      b.style.removeProperty('bottom');
      return;
    }
    b.style.removeProperty('left');
    b.style.removeProperty('right');
    // otherwise under the control if it fits there, else above it; for a control too tall for either
    // (the cat upright) at the bottom of the screen, over the control's lower part
    const need = b.offsetHeight + gap + edge;
    const fitsBelow = window.innerHeight - bars.bottom - r.bottom >= need;
    const fitsAbove = r.top - bars.top >= need;
    b.classList.toggle('below', fitsBelow);
    b.classList.toggle('above', !fitsBelow && fitsAbove);
    if (fitsBelow) {
      b.style.setProperty('top', `${r.bottom + gap}px`);
      b.style.removeProperty('bottom');
    } else {
      b.style.setProperty('bottom', fitsAbove ? `${window.innerHeight - r.top + gap}px` : `${bars.bottom + edge}px`);
      b.style.removeProperty('top');
    }
  }, [el]);

  useLayoutEffect(() => {
    if (step) place();
  }, [step, place]);
  useEffect(() => {
    if (!step) return;
    next.current?.focus();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [step, place]);
  useEffect(() => {
    if (!step) return;
    return onBack(() => { end(); return true; });   // Android's back button ends the tour
  }, [step, end]);
  useEffect(() => {
    if (!step || index === null) return;
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight') goTo(index + 1);
      else if (e.key === 'ArrowLeft') goTo(index - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [step, index, goTo, end]);

  if (!step || index === null) return null;
  // a step whose control is missing (e.g. an empty quick bar) is shown as a centred bubble
  const centred = !el;
  const last = index === steps.length - 1;
  return (
    <div className={clsx('tour', centred && 'centred')} role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-b">
      <div className="tour-hole" ref={hole} hidden={centred} />
      <div className="tour-bubble" ref={bubble}>
        <p className="tour-n">{t('tour.progress', { n: index + 1, total: steps.length })}</p>
        <h2 id="tour-t">{t(`${step.key}.t`)}</h2>
        <p id="tour-b">{t(`${step.key}.b`)}</p>
        <div className="tour-btns">
          {!last && <button className="btn ghost small" onClick={end}>{t('tour.skip')}</button>}
          <span className="grow" />
          {index > 0 && <button className="btn soft small" onClick={() => goTo(index - 1)}>{t('common.back')}</button>}
          <button className="btn small" ref={next} onClick={() => goTo(index + 1)}>{t(index === 0 ? 'tour.start' : last ? 'tour.finish' : 'tour.next')}</button>
        </div>
      </div>
    </div>
  );
}
