import { describe, expect, it } from 'vitest';
import * as st from '../store.ts';
import { csv, daysOf, report, spanFor } from './export.ts';

const labels = { date: 'Datum', time: 'Uhrzeit', drink: 'Getränk', amount: 'Menge (ml)', water: 'Wasser (%)', hydration: 'Hydrierung (ml)', milk: 'Milch', from: 'Aus App' };
const entry = (id: string, day: string, d: string, ml: number, pct: number, extra: Partial<st.Entry> = {}): st.Entry =>
  ({ id, day, d, n: d, t: st.parseKey(day).getTime() + 8 * 3600e3, ml, pct, r: 1, ...extra });

describe('export', () => {
  it('spans the last week, month and year including today, or a chosen range', () => {
    expect(spanFor('week', '2026-12-16')).toEqual({ from: '2026-12-10', to: '2026-12-16' });
    expect(daysOf(spanFor('month', '2026-12-16'))).toHaveLength(30);
    expect(daysOf(spanFor('year', '2026-12-16'))).toHaveLength(365);
    expect(spanFor('custom', '2026-12-16', { from: '2026-12-05', to: '2026-12-01' })).toEqual({ from: '2026-12-01', to: '2026-12-05' });
  });

  it('writes the span\'s entries as CSV, with ; where decimals use a comma, quoting where needed', () => {
    const es = [entry('a', '2026-12-01', 'latte', 300, 90, { opt: 'soja' }), entry('b', '2026-11-30', 'wasser', 250, 100), entry('c', '2026-12-02', 'bier', 500, -39, { src: { a: 'de.steppicrew.beercounter', s: 'drinks', i: 'x1' } })];
    const text = csv(es, { from: '2026-12-01', to: '2026-12-02' }, { labels, name: (e) => (e.d === 'latte' ? 'Latte; groß' : e.d), milkName: () => 'Sojamilch', time: () => '08:00', decimal: ',' });
    const lines = text.replace('﻿', '').trim().split('\r\n');
    expect(text.startsWith('﻿')).toBe(true);
    expect(lines).toEqual([
      'Datum;Uhrzeit;Getränk;Menge (ml);Wasser (%);Hydrierung (ml);Milch;Aus App',
      '2026-12-01;08:00;"Latte; groß";300;90;270;Sojamilch;',
      '2026-12-02;08:00;bier;500;-39;-195;;de.steppicrew.beercounter',
    ]);
  });

  it('sums up a span for the report, by day or by week', () => {
    const totals: Record<string, number> = { '2026-12-01': 2500, '2026-12-02': 1500 };
    const r = report({ from: '2026-12-01', to: '2026-12-03' }, (d) => totals[d] ?? 0, () => 2000, (d) => (totals[d] ? 3 : 0));
    expect(r).toMatchObject({ logged: 2, reachedDays: 1, total: 4000, average: 2000, perWeek: false });
    expect(r.bars).toHaveLength(3);
    const y = report({ from: '2026-01-01', to: '2026-12-31' }, () => 1400, () => 2000, () => 1);
    expect(y.perWeek).toBe(true);
    expect(y.bars).toHaveLength(53);
    expect(y.bars[0]).toMatchObject({ value: 1400, goal: 2000 });
  });
});
