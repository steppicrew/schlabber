import type { JSX, ReactNode } from 'react';
import * as st from '../store.ts';
import { date as fmtDate, t } from '../i18n/index.ts';
import { closeSheet, toast, useUi } from '../ui.ts';
import { blub, celebrate, confetti, dropAnimation } from '../lib/effects.ts';
import { signed } from '../lib/format.ts';
import { plugin } from '../native.ts';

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
  return shareFile(new Blob([text], { type }), name, title, shared, downloaded);
}

/** The Android app's share menu (the WebView has no Web Share API). */
const nativeShare = plugin<{
  file(o: { name: string; type: string; data: string; title: string; text?: string }): Promise<void>;
  text(o: { text: string; title: string }): Promise<void>;
}>('Share');

/** Base64 of a blob, without the data-URL prefix. */
const base64 = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).replace(/^[^,]*,/, ''));
  r.onerror = () => reject(r.error ?? new Error('read'));
  r.readAsDataURL(blob);
});

/** Shares a file: Android's share menu in the app, the Web Share API or a download in a browser.
 *  shared / downloaded: the toasts for the two ways ('' for none); text: a message to go with it. */
export async function shareFile(blob: Blob, name: string, title: string, shared: string, downloaded: string, text = ''): Promise<boolean> {
  if (nativeShare) {
    try { await nativeShare.file({ name, type: blob.type, data: await base64(blob), title, text }); if (shared) toast(shared); return true; }
    catch { toast(t('common.failed')); return false; }
  }
  const file = new File([blob], name, { type: blob.type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title, ...(text ? { text } : {}) });
      if (shared) toast(shared);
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

/** Shares a message (a link): Android's share menu, the Web Share API, else false (offer copying instead). */
export async function shareMessage(text: string, title: string): Promise<boolean> {
  try {
    if (nativeShare) { await nativeShare.text({ text, title }); return true; }
    if (navigator.share) { await navigator.share({ text, title }); return true; }
  } catch (e) { if (e instanceof Error && e.name === 'AbortError') return true; }
  return false;
}
