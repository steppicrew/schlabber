// Export (a Pro feature in the Android app): pick a time span, then a table (CSV) or a report (PDF).
// Without Pro the Pro sheet comes first: what it brings, the price, buy and restore.
import { useState, type JSX } from 'react';
import clsx from 'clsx';
import * as st from '../store.ts';
import { MILK_OPTIONS } from '../data.ts';
import { dec, t } from '../i18n/index.ts';
import { csv, daysOf, report, spanFor, type SpanKind } from '../lib/export.ts';
import * as pro from '../pro.ts';
import { closeSheet, openSheet, toast, useUi } from '../ui.ts';
import { SheetHead, shareText } from './common.tsx';

/** Export, or first the Pro sheet when Pro is not unlocked. */
export function openExport(): void {
  if (pro.usePro.getState().unlocked) openSheet(<ExportSheet />);
  else openSheet(<ProSheet then={() => openSheet(<ExportSheet />)} />);
}

const hhmm = (ts: number): string => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function ExportSheet(): JSX.Element {
  const today = st.today();
  const [kind, setKind] = useState<SpanKind>('month');
  const [from, setFrom] = useState(st.addDays(today, -13));
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState(false);
  const span = spanFor(kind, today, { from, to });
  const entries = st.state().entries.filter((e) => e.day >= span.from && e.day <= span.to);
  const days = new Set(entries.map((e) => e.day)).size;

  const toCsv = async (): Promise<void> => {
    setBusy(true);
    const text = csv(st.state().entries, span, {
      labels: { date: t('export.colDate'), time: t('export.colTime'), drink: t('export.colDrink'), amount: t('export.colAmount'), water: t('export.colWater'),
        hydration: t('export.colHydration'), milk: t('export.colMilk'), from: t('export.colFrom') },
      name: st.entryName, milkName: (id) => MILK_OPTIONS.find((m) => m.id === id)?.name ?? id, time: hhmm,
      decimal: dec(1.5).includes(',') ? ',' : '.',
    });
    const name = t('export.fileName', { from: span.from, to: span.to });
    if (await shareText(text, name, 'text/csv', t('export.title'), t('export.shared'), t('export.downloaded'))) closeSheet();
    setBusy(false);
  };
  const toPdf = async (): Promise<void> => {
    setBusy(true);
    useUi.setState({ report: report(span, st.totalOn, st.goalOn, (d) => st.entriesOn(d).length) });
    // the report is laid out in the next frame; then the print dialog takes the page as it is
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)));
    try { await pro.print(t('export.pdfName', { from: span.from, to: span.to })); closeSheet(); }
    catch (e) { toast((e instanceof Error && e.message) || t('common.failed'), null, 6000); }
    setBusy(false);
  };

  const kinds: [SpanKind, string][] = [['week', t('export.week')], ['month', t('export.month')], ['year', t('export.year')], ['custom', t('export.custom')]];
  return (
    <>
      <SheetHead title={t('export.title')} sub={t('export.lead')} />
      <div className="chips">{kinds.map(([k, label]) => <button key={k} className={clsx('chip', kind === k && 'on')} onClick={() => setKind(k)}>{label}</button>)}</div>
      {kind === 'custom' && <div className="when export-range">
        <label className="field"><span>{t('export.from')}</span><input className="input" type="date" value={from} max={today} onChange={(e) => { if (st.isKey(e.target.value)) setFrom(e.target.value); }} /></label>
        <label className="field"><span>{t('export.to')}</span><input className="input" type="date" value={to} max={today} onChange={(e) => { if (st.isKey(e.target.value)) setTo(e.target.value); }} /></label>
      </div>}
      <p className="preview">{t('export.summary', { n: entries.length, days, total: daysOf(span).length })}</p>
      <div className="btns">
        <button className="btn" disabled={busy || !entries.length} onClick={() => void toPdf()}>{t('export.pdf')}</button>
        <button className="btn soft" disabled={busy || !entries.length} onClick={() => void toCsv()}>{t('export.csv')}</button>
      </div>
    </>
  );
}

function ProSheet({ then }: { then: () => void }): JSX.Element {
  const p = pro.usePro();
  const buy = async (): Promise<void> => {
    const r = await pro.buy();
    if (r === 'purchased') { toast(t('pro.thanks')); then(); }
    else if (r === 'pending') toast(t('pro.pending'), null, 6000);
    else if (r === 'error') toast(t('pro.failed'), null, 6000);
  };
  const restore = async (): Promise<void> => {
    await pro.refresh();
    if (pro.usePro.getState().unlocked) { toast(t('pro.restored')); then(); } else toast(t('pro.notFound'));
  };
  return (
    <>
      <SheetHead title={t('pro.title')} sub={t('pro.lead')} />
      <ul className="pro-list">
        <li>{t('pro.csv')}</li>
        <li>{t('pro.pdf')}</li>
        <li>{t('pro.future')}</li>
      </ul>
      {p.pending && <p className="small-note">{t('pro.pending')}</p>}
      <div className="btns">
        <button className="btn" disabled={p.busy || !p.available} onClick={() => void buy()}>{p.price ? t('pro.buy', { price: p.price }) : p.checked ? t('pro.unavailable') : t('pro.checking')}</button>
        <button className="btn ghost small" disabled={p.busy} onClick={() => void restore()}>{t('pro.restore')}</button>
      </div>
      <p className="small-note">{t('pro.note')}</p>
    </>
  );
}
