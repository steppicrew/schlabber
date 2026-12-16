import type { JSX } from 'react';
import clsx from 'clsx';
import { ANIMALS, MILK_OPTIONS, animalById } from '../data.ts';
import * as st from '../store.ts';
import { date as fmtDate, t, time as fmtTime } from '../i18n/index.ts';
import { fmt, liters, ml, signed } from '../lib/format.ts';
import { AnimalView, DrinkIcon, TopBar } from '../components/common.tsx';
import { ExportIcon } from '../components/icons.tsx';
import { openExport } from '../sheets/index.ts';
import { useUi, type ChartMode } from '../ui.ts';
import { dateLabel, openAdd, openCatalog } from '../sheets/index.ts';

const WD = (): string[] => t('history.wd').split(',');   // Monday first

export function History(): JSX.Element {
  st.useData((s) => s.rev);
  const first = useUi((s) => s.month);
  const sel = useUi((s) => s.sel);
  const mode = useUi((s) => s.mode);
  const td = st.today();
  const daysInMonth = new Date(+first.slice(0, 4), +first.slice(5, 7), 0).getDate();
  const lead = st.weekday(first);
  const cells: JSX.Element[] = [];
  for (let i = 0; i < lead; i++) cells.push(<span key={'l' + i} />);
  for (let i = 0; i < daysInMonth; i++) {
    const k = st.addDays(first, i);
    const fut = k > td;
    const hit = !fut && st.reached(k);
    const p = fut ? 0 : Math.max(0, Math.min(100, Math.round((st.totalOn(k) / st.goalOn(k)) * 100)));
    const wd = st.weekday(k);
    const jl = hit && wd > 0 && i > 0 && st.reached(st.addDays(k, -1));
    const jr = hit && wd < 6 && i < daysInMonth - 1 && st.addDays(k, 1) <= td && st.reached(st.addDays(k, 1));
    cells.push(
      <button key={k} className={clsx('d', fut && 'future', hit && 'hit', !hit && p > 0 && 'some', jl && 'jl', jr && 'jr', k === td && 'today', k === sel && 'sel')}
        onClick={() => useUi.setState({ sel: k })} disabled={fut} aria-label={`${dateLabel(k)}: ${p} %`}>
        {!hit && p > 0 && k !== sel && <svg className="ring" viewBox="0 0 38 38"><circle cx="19" cy="19" r="17" pathLength="100" strokeDasharray={`${p} 100`} /></svg>}
        <span className="n">{i + 1}</span></button>,
    );
  }
  const monthName = fmtDate(st.parseKey(first), { month: 'long', year: 'numeric' });
  const shift = (n: number): string => { const d = st.parseKey(first); d.setMonth(d.getMonth() + n); return st.keyOf(d); };
  const prevMonth = shift(-1), nextMonth = shift(1);

  const selTotal = st.totalOn(sel), selGoal = st.goalOn(sel);
  const entries = st.entriesOn(sel);
  const hist = st.history();
  const streak = st.currentStreak();
  const modes: [ChartMode, string][] = [['tage', t('history.days')], ['wochen', t('history.weeks')], ['monate', t('history.months')]];

  return (
    <section className="view">
      <TopBar title={t('history.title')} right={<button className="icon-btn" onClick={openExport} aria-label={t('export.title')}><ExportIcon /></button>} />
      <div className="scroll">
        <div className="card">
          <div className="cal-head"><button className="nav-btn" onClick={() => useUi.setState({ month: prevMonth })} aria-label={t('history.prevMonth')}>‹</button>
            <h2>{monthName}</h2><button className="nav-btn" onClick={() => useUi.setState({ month: nextMonth })} disabled={nextMonth > td} aria-label={t('history.nextMonth')}>›</button></div>
          <div className="cal">{WD().map((w) => <span key={w} className="wd">{w}</span>)}{cells}</div>
        </div>
        <div className="card">
          <h3>{dateLabel(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
          <div className="day-sum">
            <AnimalView key={sel} id="day-animal" animal={animalById(st.state().animals.active)} frac={Math.max(0, selTotal / selGoal)} happy={st.reached(sel)} bubbles={false} />
            <div><div className={clsx('big', selTotal < 0 && 'neg')}>{ml(selTotal)}</div>
              <p>{t('history.ofGoal', { pct: Math.max(0, Math.round((selTotal / selGoal) * 100)), goal: liters(selGoal) })}{st.reached(sel) ? t('history.done') : ''}</p></div></div>
          <button className="btn soft small" onClick={() => openCatalog(sel)}>{sel === td ? t('history.add') : t('history.addLater')}</button>
          <div>{entries.length ? entries.map((e) => {
            const d = st.drink(e.d);
            const h = st.hyd(e.ml, e.pct);
            const opt = e.opt ? MILK_OPTIONS.find((o) => o.id === e.opt)?.name : '';
            return (
              <button key={e.id} className="row" onClick={() => openAdd(null, { entry: e })}><DrinkIcon d={d} /><span className="grow"><span className="t">{st.entryName(e)}</span>
                <span className="s">{fmt(e.ml)} ml{opt ? ` · ${opt}` : ''} · {fmtTime(new Date(e.t))}</span></span><span className={clsx('v', h < 0 && 'neg')}>{signed(h)}</span></button>
            );
          }) : <p className="empty-note">{t('history.empty')}</p>}</div>
        </div>
        <div className="stats">
          <div className="stat"><b>{streak}</b><span>{t('history.streak')}</span></div>
          <div className="stat"><b>{hist.longest}</b><span>{t('history.longest')}</span></div>
          <div className="stat"><b>{hist.fullWeeks}</b><span>{t('history.fullWeeks')}</span></div>
          <div className="stat"><b>{liters(hist.avg)}</b><span>{t('history.avg')}</span></div>
          <div className="stat"><b>{hist.hits}/{hist.days}</b><span>{t('history.hits')}</span></div>
          <div className="stat"><b>{st.state().animals.unlocked.length}/{ANIMALS.length}</b><span>{t('history.animals')}</span></div>
        </div>
        <div className="card mt">
          <div className="seg">{modes.map(([k, n]) => <button key={k} className={clsx(mode === k && 'on')} onClick={() => useUi.setState({ mode: k, off: 0 })}>{n}</button>)}</div>
          <Chart />
        </div>
      </div>
    </section>
  );
}

interface Bar { v: number; goal: number; label: string; sub?: string; cur: boolean; hit: boolean }

function Chart(): JSX.Element {
  const mode = useUi((s) => s.mode);
  const off = useUi((s) => s.off);
  const td = st.today();
  const bars: Bar[] = [];
  let title: string;
  if (mode === 'tage') {
    const end = st.addDays(td, -7 * off);
    for (let i = 6; i >= 0; i--) {
      const k = st.addDays(end, -i);
      bars.push({ v: st.totalOn(k), goal: st.goalOn(k), label: WD()[st.weekday(k)]!, cur: k === td, hit: st.reached(k) });
    }
    title = off === 0 ? t('history.last7') : `${dateLabel(st.addDays(end, -6), { day: 'numeric', month: 'short' })} – ${dateLabel(end, { day: 'numeric', month: 'short' })}`;
  } else if (mode === 'wochen') {
    const thisMon = st.mondayOf(td);
    for (let i = 7; i >= 0; i--) {
      const mon = st.addDays(thisMon, -7 * (i + 8 * off));
      let sum = 0, n = 0, hits = 0, goal = 0;
      for (let j = 0; j < 7; j++) { const k = st.addDays(mon, j); if (k > td) break; sum += st.totalOn(k); goal += st.goalOn(k); n++; if (st.reached(k)) hits++; }
      bars.push({ v: n ? Math.round(sum / n) : 0, goal: n ? goal / n : st.goalOn(td), label: t('history.weekLabel', { d: +mon.slice(8), m: +mon.slice(5, 7) }), sub: n ? `${hits}/${n}` : '', cur: mon === thisMon, hit: n === 7 && hits === 7 });
    }
    title = t('history.weekTitle');
  } else {
    const d = st.parseKey(td.slice(0, 7) + '-01');
    d.setMonth(d.getMonth() - 6 * off);
    for (let i = 5; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1, 12);
      const first = st.keyOf(m);
      let sum = 0, n = 0, goal = 0;
      for (let k = first; k.slice(0, 7) === first.slice(0, 7) && k <= td; k = st.addDays(k, 1)) { sum += st.totalOn(k); goal += st.goalOn(k); n++; }
      bars.push({ v: n ? Math.round(sum / n) : 0, goal: n ? goal / n : st.goalOn(td), label: fmtDate(m, { month: 'short' }).replace('.', ''), cur: i === 0 && off === 0, hit: n > 0 && sum / n >= goal / n });
    }
    title = t('history.monthTitle');
  }
  const W = 340, H = 210, top = 34, base = 180;
  const max = Math.max(...bars.map((b) => b.v), ...bars.map((b) => b.goal), 1) * 1.05;
  const bw = (W - 20) / bars.length;
  const y = (v: number): number => base - (Math.max(0, v) / max) * (base - top);
  const goalNow = bars[bars.length - 1]!.goal;
  return (
    <>
      <div className="chart-nav"><button className="nav-btn" onClick={() => useUi.setState({ off: off + 1 })} aria-label={t('history.earlier')}>‹</button><h3>{title}</h3>
        <button className="nav-btn" onClick={() => useUi.setState({ off: Math.max(0, off - 1) })} disabled={off === 0} aria-label={t('history.later')}>›</button></div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {bars.map((b, i) => {
          const x = 10 + i * bw + bw * 0.14, w = bw * 0.72, yy = y(b.v), h = Math.max(b.v > 0 ? 4 : 0, base - yy);
          const cx = (x + w / 2).toFixed(1);
          return (
            <g key={i}>
              <rect className={clsx('bar', !b.hit && 'miss')} x={x.toFixed(1)} y={(base - h).toFixed(1)} width={w.toFixed(1)} height={h.toFixed(1)} rx="8" />
              {b.v ? <text className="lbl" x={cx} y={(base - h - 7).toFixed(1)}>{liters(b.v, 1).replace('\u00a0', '')}</text> : null}
              <text className={clsx('ax', b.cur && 'cur')} x={cx} y={base + 18}>{b.label}</text>
              {b.sub ? <text className="ax" x={cx} y={base + 30}>{b.sub}</text> : null}
            </g>
          );
        })}
        <line className="goal" x1="6" x2={W - 6} y1={y(goalNow).toFixed(1)} y2={y(goalNow).toFixed(1)} />
      </svg>
    </>
  );
}
