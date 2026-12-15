import { useLayoutEffect, useRef, type JSX } from 'react';
import clsx from 'clsx';
import { animalById } from '../data.ts';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { fmt, liters } from '../lib/format.ts';
import { countTo } from '../lib/effects.ts';
import { AnimalView, DrinkIcon } from '../components/common.tsx';
import { CalIcon, GearIcon, PawIcon } from '../components/icons.tsx';
import { go, useUi } from '../ui.ts';
import { backupFile, openAdd, openCatalog, openReward } from '../sheets/index.ts';
import { useAutoTour } from '../components/Tour.tsx';

/** The big number: counts up or down to a new total, or jumps there. */
function Amount({ total, animate, delay }: { total: number; animate: boolean; delay: number }): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (): void => {
      if (shown.current == null || !animate) el.textContent = fmt(total);
      else countTo(el, shown.current, total, fmt);
      shown.current = total;
    };
    if (shown.current == null || !delay) { apply(); return; }
    const timer = setTimeout(apply, delay);
    return () => clearTimeout(timer);
  }, [total, animate, delay]);
  return <div className={clsx('amount', total < 0 && 'neg')} id="amt"><span id="amtn" ref={ref} /><small>ml</small></div>;
}

/** Which reminders the home screen shows now: add yesterday's drinks (mornings), make a backup (monthly). */
function banners(td: string, pending: number): { y: string; forgot: boolean; month: string; backupDue: boolean } {
  const s = st.state();
  const y = st.addDays(td, -1);
  const hour = new Date().getHours();
  const forgot = !pending && hour < 11 && s.entries.length > 0 && !st.reached(y) && (st.totalOn(y) > 0 || st.reached(st.addDays(y, -1))) && s.settings.dismissed.nachtrag !== td;
  const month = td.slice(0, 7);
  const backupDue = !pending && s.entries.length >= 20 && Date.now() - s.settings.lastBackup > 30 * 864e5 && s.settings.dismissed.backup !== month;
  return { y, forgot, month, backupDue };
}

export function Home(): JSX.Element {
  useAutoTour();
  const rev = st.useData((s) => s.rev);
  const fx = st.useData((s) => s.fx);
  const hold = useUi((s) => s.homeHold);
  useUi((s) => s.day);
  const s = st.state();
  const td = st.today();
  const total = st.totalOn(td);
  const goal = st.goalOn(td);
  const frac = Math.max(0, total / goal);
  const happy = total >= goal;
  const animate = fx === 'animate';
  const delay = hold.rev === rev ? hold.ms : 0;
  const n = st.currentStreak();

  const pending = st.pendingRewards();
  const { y, forgot, month, backupDue } = banners(td, pending);
  const dismiss = (k: string, v: string): void => st.dismiss(k, v);

  // quick bar: the chosen drinks, then up to three recently drunk ones that aren't among them
  const q = st.quickDrinks();
  const recent = st.recentDrinks(10).filter((d) => !q.some((x) => x.id === d.id)).slice(0, 3);
  const tile = (d: st.Drink, isRecent: boolean): JSX.Element => (
    <button key={(isRecent ? 'r-' : 'q-') + d.id} className={clsx('qd', isRecent && 'recent')} onClick={() => openAdd(d.id)}
      aria-label={isRecent ? t('home.recent', { name: d.name }) : undefined}>
      <span className="ic"><DrinkIcon d={d} /><span className="plus">+</span></span><span className="nm">{d.name}</span>
      <span className="ml">{fmt(st.lastChoice(d.id)?.ml ?? d.ml)} ml</span>
    </button>
  );

  return (
    <section className="view" id="home">
      <header className="top">
        <button className={clsx('streak', n === 0 && 'zero')} onClick={() => go('animals')} id="streak" aria-label={t('home.streakAria', { n })}>
          <span className="paw"><PawIcon /></span><b>{n}</b><span>{t('common.days', { n })}</span>
        </button>
        <div className="top-r">
          <button className="icon-btn" id="nav-history" onClick={() => go('history')} aria-label={t('home.history')}><CalIcon /></button>
          <button className="icon-btn" id="nav-settings" onClick={() => go('settings')} aria-label={t('home.settings')}><GearIcon /></button>
        </div>
      </header>
      <div className="hero">
        <Amount total={total} animate={animate} delay={delay} />
        <div className="sub" id="sub">{t('common.hydration')} · <b>{Math.max(0, Math.round(frac * 100))} %</b> {t('common.of')} {liters(goal)}</div>
      </div>
      <AnimalView id="stage" className="stage" animal={animalById(s.animals.active)} frac={frac} happy={happy} animate={animate} delay={delay} />
      <div id="banners">
        {pending > 0 && (
          <button className="banner reward" onClick={openReward}><span className="b-ico">🎁</span><span>{t('home.rewards', { n: pending })}</span><span>›</span></button>
        )}
        {forgot && (
          <div className="banner"><span className="b-ico">🕙</span><span>{t('home.forgot')} <button className="link" onClick={() => openCatalog(y)}>{t('home.addLater')}</button></span>
            <button className="x" onClick={() => dismiss('nachtrag', td)} aria-label={t('common.hide')}>✕</button></div>
        )}
        {backupDue && (
          <div className="banner"><span className="b-ico">💾</span><span>{t('home.backupDue')} <button className="link" onClick={() => void backupFile()}>{t('home.backupNow')}</button></span>
            <button className="x" onClick={() => dismiss('backup', month)} aria-label={t('common.hide')}>✕</button></div>
        )}
        {st.saveProblem() && <div className="banner"><span className="b-ico">⚠️</span><span>{t('home.saveProblem')}</span></div>}
      </div>
      <nav className="quick" id="quick" aria-label={t('home.drinks')}>
        {q.map((d) => tile(d, false))}{recent.map((d) => tile(d, true))}
        <button className="qd more" id="quick-more" onClick={() => openCatalog()}><span className="ic"><span className="circle">＋</span></span><span className="nm">{t('home.allDrinks')}</span></button>
      </nav>
    </section>
  );
}
