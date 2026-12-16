import type { JSX, ReactNode } from 'react';
import * as st from '../store.ts';
import { date as fmtDate, t } from '../i18n/index.ts';
import { closeSheet, toast, useUi } from '../ui.ts';
import { blub, celebrate, confetti, dropAnimation } from '../lib/effects.ts';
import { signed } from '../lib/format.ts';

/** A sheet's title row: optional icon, title, optional subline, optional extra button and the close button. */
export function SheetHead({ icon, title, sub, extra }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; extra?: ReactNode }): JSX.Element {
  return (
    <div className="sheet-head">{icon}<div className="grow"><h2>{title}</h2>{sub != null && <p>{sub}</p>}</div>{extra}
      <button className="close" onClick={() => closeSheet()} aria-label={t('common.close')}>✕</button></div>
  );
}

/** "Heute", "Gestern" or a short date. */
export function dateLabel(k: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  const td = st.today();
  if (k === td) return t('common.today');
  if (k === st.addDays(td, -1)) return t('common.yesterday');
  return fmtDate(st.parseKey(k), opts);
}

/** Feedback after a new entry: the drop, the sound, a toast with undo, and the goal and reward moments. */
export function afterAdd(e: st.Entry, before: number, pendingBefore: number, openReward: () => void): void {
  const goal = st.goalOn(e.day);
  const after = st.totalOn(e.day);
  const h = st.hyd(e.ml, e.pct);
  const isToday = e.day === st.today();
  if (useUi.getState().view === 'home' && isToday) {
    dropAnimation();
    useUi.setState({ homeHold: { rev: st.useData.getState().rev, ms: 350 } });
  }
  blub(st.state().settings.sound && h > 0);
  toast(`${signed(h)} · ${st.entryName(e)}${isToday ? '' : ` · ${t('add.addedLater', { day: dateLabel(e.day) })}`}`,
    { label: t('common.undo'), fn: () => { st.removeEntry(e.id); } });
  const crossed = before < goal && after >= goal;
  if (crossed) {
    setTimeout(() => {
      confetti();
      blub(st.state().settings.sound, true);
      celebrate(isToday ? t('add.goalToday') : t('add.goalDay', { day: dateLabel(e.day) }));
    }, 900);
  }
  if (st.pendingRewards() > pendingBefore) setTimeout(openReward, crossed ? 3000 : 1200);
}

/** Shares a text as a file through Android's share sheet (or downloads it in a browser); true when done.
 *  shared / downloaded: the toasts for the two ways. */
export async function shareText(text: string, name: string, type: string, title: string, shared: string, downloaded: string): Promise<boolean> {
  const file = new File([text], name, { type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      toast(shared);
      return true;
    }
  } catch (e) { if (e instanceof Error && e.name === 'AbortError') return false; }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(downloaded);
  return true;
}
