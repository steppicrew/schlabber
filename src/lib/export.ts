// What the Pro export produces, without any UI: the time span, the CSV text and the report's numbers.
// Kept pure (data in, data out) so it is tested in export.test.ts.
import * as st from '../store.ts';

export type SpanKind = 'week' | 'month' | 'year' | 'custom';
export interface Span { from: string; to: string }

/** The last 7 days, 30 days or 365 days up to today (inclusive), or the given days. */
export function spanFor(kind: SpanKind, today: string, custom?: Span): Span {
  if (kind === 'custom' && custom) return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
  const days = kind === 'week' ? 7 : kind === 'month' ? 30 : 365;
  return { from: st.addDays(today, -(days - 1)), to: today };
}

/** Every day of a span, oldest first. */
export function daysOf(span: Span): string[] {
  const out: string[] = [];
  for (let d = span.from; d <= span.to && out.length < 3700; d = st.addDays(d, 1)) out.push(d);
  return out;
}

export interface CsvLabels {
  date: string; time: string; drink: string; amount: string; water: string; hydration: string; milk: string; from: string;
}
export interface CsvOptions {
  labels: CsvLabels;
  /** the drink's name in the active language */
  name: (e: st.Entry) => string;
  milkName: (id: string) => string;
  /** 'HH:MM' for a time */
  time: (ts: number) => string;
  /** ',' where the language writes 4,5 (then the separator is ';', as spreadsheets there expect) */
  decimal: '.' | ',';
}

/** One row per entry of the span, oldest first, as a spreadsheet opens it (UTF-8 with BOM). */
export function csv(entries: st.Entry[], span: Span, o: CsvOptions): string {
  const sep = o.decimal === ',' ? ';' : ',';
  const cell = (v: string | number): string => {
    const s = String(v);
    return /[";,\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const l = o.labels;
  const rows = [[l.date, l.time, l.drink, l.amount, l.water, l.hydration, l.milk, l.from]];
  const list = entries.filter((e) => e.day >= span.from && e.day <= span.to).sort((a, b) => a.t - b.t);
  for (const e of list) {
    rows.push([e.day, o.time(e.t), o.name(e), String(e.ml), String(e.pct), String(st.hyd(e.ml, e.pct)), e.opt ? o.milkName(e.opt) : '', e.src?.a ?? '']);
  }
  return '﻿' + rows.map((r) => r.map(cell).join(sep)).join('\r\n') + '\r\n';
}

export interface DayRow { day: string; total: number; goal: number; reached: boolean; drinks: number }
export interface Report {
  span: Span;
  days: DayRow[];
  /** days with at least one entry */
  logged: number;
  reachedDays: number;
  total: number;
  /** average over the logged days (0 if none) */
  average: number;
  /** the chart's bars: one per day up to ~92 days, else one per week (sum / 7 days) */
  bars: { label: string; value: number; goal: number }[];
  perWeek: boolean;
}

/** The report's numbers: per day, the summary and the chart bars. */
export function report(span: Span, total: (d: string) => number, goal: (d: string) => number, count: (d: string) => number): Report {
  const days = daysOf(span).map((day) => {
    const t = total(day), g = goal(day);
    return { day, total: t, goal: g, reached: t >= g, drinks: count(day) };
  });
  const logged = days.filter((d) => d.drinks > 0);
  const sum = logged.reduce((s, d) => s + d.total, 0);
  const perWeek = days.length > 92;
  let bars: Report['bars'];
  if (!perWeek) bars = days.map((d) => ({ label: d.day, value: d.total, goal: d.goal }));
  else {
    bars = [];
    for (let i = 0; i < days.length; i += 7) {
      const w = days.slice(i, i + 7);
      bars.push({ label: w[0]!.day, value: Math.round(w.reduce((s, d) => s + d.total, 0) / w.length), goal: Math.round(w.reduce((s, d) => s + d.goal, 0) / w.length) });
    }
  }
  return {
    span, days, logged: logged.length, reachedDays: days.filter((d) => d.drinks > 0 && d.reached).length,
    total: sum, average: logged.length ? Math.round(sum / logged.length) : 0, bars, perWeek,
  };
}
