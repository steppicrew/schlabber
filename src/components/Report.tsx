// The PDF report: laid out only for printing (Android's print dialog ➔ "Save as PDF"). On screen it
// is hidden; in print everything else is (see the print styles in app.scss). Light colours always.
import type { JSX } from 'react';
import * as st from '../store.ts';
import { date as fmtDate, t } from '../i18n/index.ts';
import { fmt, liters } from '../lib/format.ts';
import { useUi } from '../ui.ts';

const W = 680, H = 180, PAD = 4;

export function Report(): JSX.Element | null {
  const r = useUi((s) => s.report);
  if (!r) return null;
  const name = st.state().profile?.name;
  const day = (k: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string => fmtDate(st.parseKey(k), o);
  const max = Math.max(1, ...r.bars.map((b) => Math.max(b.value, b.goal)));
  const bw = (W - PAD * 2) / r.bars.length;
  const y = (v: number): number => H - (Math.max(0, v) / max) * (H - 10);
  // one table row per day up to three months, else per week (the chart's bars)
  const rows = r.perWeek
    ? r.bars.map((b) => ({ key: b.label, label: t('report.weekOf', { day: day(b.label, { day: 'numeric', month: 'short' }) }), total: b.value, goal: b.goal, reached: b.value >= b.goal, drinks: -1 }))
    : r.days.map((d) => ({ key: d.day, label: day(d.day, { weekday: 'short', day: 'numeric', month: 'short' }), total: d.total, goal: d.goal, reached: d.reached, drinks: d.drinks }));
  return (
    <div className="print-report">
      <header>
        <h1>{t('report.title')}</h1>
        <p>{name ? `${name} · ` : ''}{day(r.span.from)} – {day(r.span.to)}</p>
      </header>
      <div className="rep-sum">
        <div><b>{liters(r.average)}</b><span>{t('report.average')}</span></div>
        <div><b>{r.reachedDays} / {r.logged}</b><span>{t('report.reached')}</span></div>
        <div><b>{liters(r.total, 1)}</b><span>{t('report.total')}</span></div>
        <div><b>{liters(st.goalOn(r.span.to))}</b><span>{t('report.goal')}</span></div>
      </div>
      <h2>{r.perWeek ? t('report.chartWeeks') : t('report.chartDays')}</h2>
      <svg className="rep-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('report.chartDays')}>
        {r.bars.map((b, i) => (
          <g key={b.label}>
            <rect x={PAD + i * bw + bw * 0.15} y={y(b.value)} width={Math.max(1, bw * 0.7)} height={H - y(b.value)} rx={Math.min(3, bw * 0.2)} className={b.value >= b.goal ? 'ok' : 'low'} />
            <line x1={PAD + i * bw} x2={PAD + (i + 1) * bw} y1={y(b.goal)} y2={y(b.goal)} className="goal" />
          </g>
        ))}
      </svg>
      <p className="rep-legend"><span className="ok" /> {t('report.legendOk')} <span className="low" /> {t('report.legendLow')} <span className="goal" /> {t('report.legendGoal')}</p>
      <table>
        <thead><tr><th>{r.perWeek ? t('report.week') : t('report.day')}</th><th>{t('report.hydration')}</th><th>{t('report.goalCol')}</th><th /></tr></thead>
        <tbody>{rows.map((x) => (
          <tr key={x.key} className={x.drinks === 0 ? 'empty' : ''}><td>{x.label}</td><td>{x.drinks === 0 ? '–' : `${fmt(x.total)} ml`}</td><td>{fmt(x.goal)} ml</td><td>{x.drinks !== 0 && x.reached ? '✓' : ''}</td></tr>
        ))}</tbody>
      </table>
      <p className="rep-foot">{t('report.foot', { date: fmtDate(new Date()) })}</p>
    </div>
  );
}
