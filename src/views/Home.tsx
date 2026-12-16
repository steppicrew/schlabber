import { useEffect, useLayoutEffect, useRef, type JSX } from 'react';
import clsx from 'clsx';
import { animalById } from '../data.ts';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { fmt, liters } from '../lib/format.ts';
import { countTo } from '../lib/effects.ts';
import { AnimalView, DrinkIcon } from '../components/common.tsx';
import { CalIcon, GearIcon, PawIcon } from '../components/icons.tsx';
import { go, toast, useUi } from '../ui.ts';
import { openAdd, openBackup, openCatalog, openProfile, openReward } from '../sheets/index.ts';
import { shareGoal } from '../sheets/share.ts';
import { useAutoTour } from '../components/Tour.tsx';
import * as adx from '../adx.ts';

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

/** How many of the last added drinks lead the drink bar. */
const RECENT = 4;

/** Which reminders the home screen shows now: add yesterday's drinks (mornings), make a backup (monthly).
 *  (The yearly profile check is st.profileCheckDue.) */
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
  // Android: an installed app that can receive the drinks (e.g. Kladde) and isn't connected; after ✕ it
  // comes back a month later (or at once for another app), and never once the app is connected
  const offers = adx.unconnectedReceivers(adx.useAdx(), s.settings.adxNever);
  const offer = offers.length && adx.offerDue(s.settings.dismissed.adxoffer, offers, td) ? offers[0]! : null;
  const connectOffer = async (): Promise<void> => {
    if (!offer) return;
    try {
      const x = await adx.connect(offer.packageName);
      if (x.state === 'CONNECTED') toast(t('adx.connected'), s.entries.length ? { label: t('adx.backfill'), fn: () => void adx.backfill(x.packageName).then((n) => toast(n ? t('adx.backfillQueued') : t('adx.backfillNone'))) } : null, 8000);
    } catch (err) { toast((err instanceof Error && err.message) || t('adx.connectFailed'), null, 6000); }
  };

  // drink bar: the last four added, newest first, then the favourites (★ in the drink list) not among them
  const recent = st.recentDrinks(RECENT);
  const q = st.quickDrinks().filter((d) => !recent.some((x) => x.id === d.id));
  // a newly added drink leads the bar: scroll back to it (e.g. after "all drinks" at the far end)
  const bar = useRef<HTMLElement>(null);
  const first = recent[0]?.id;
  const shownFirst = useRef(first);
  useEffect(() => {
    if (first === shownFirst.current) return;
    shownFirst.current = first;
    bar.current?.scrollTo({ left: 0, top: 0, behavior: 'smooth' });   // top: the bar stands upright in landscape
  }, [first]);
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
        {happy && !pending && s.settings.dismissed.share !== td && (
          <div className="banner"><span className="b-ico">🎉</span><span>{t('share.banner')} <button className="link" onClick={() => void shareGoal()}>{t('share.button')}</button></span>
            <button className="x" onClick={() => dismiss('share', td)} aria-label={t('common.hide')}>✕</button></div>
        )}
        {forgot && (
          <div className="banner"><span className="b-ico">🕙</span><span>{t('home.forgot')} <button className="link" onClick={() => openCatalog(y)}>{t('home.addLater')}</button></span>
            <button className="x" onClick={() => dismiss('nachtrag', td)} aria-label={t('common.hide')}>✕</button></div>
        )}
        {backupDue && (
          <div className="banner"><span className="b-ico">💾</span><span>{t('home.backupDue')} <button className="link" onClick={openBackup}>{t('home.backupNow')}</button></span>
            <button className="x" onClick={() => dismiss('backup', month)} aria-label={t('common.hide')}>✕</button></div>
        )}
        {!pending && st.profileCheckDue() && (
          <div className="banner"><span className="b-ico">⚖️</span><span>{t('home.profileDue', { kg: s.profile?.weight ?? 0 })}{' '}
            <button className="link" onClick={openProfile}>{t('home.profileCheck')}</button> · <button className="link" onClick={st.confirmProfile}>{t('home.profileOk')}</button></span></div>
        )}
        {!pending && offer && (
          <div className="banner"><span className="b-ico">🔗</span><span>{t('home.adxOffer', { app: offer.label })}{' '}
            <button className="link" onClick={() => void connectOffer()}>{t('adx.connect')}</button> · <button className="link" onClick={() => st.neverOffer(offer.packageName)}>{t('home.adxNever')}</button></span>
            <button className="x" onClick={() => dismiss('adxoffer', adx.offerDismissed(offers, td))} aria-label={t('home.adxLater')}>✕</button></div>
        )}
        {st.saveProblem() && <div className="banner"><span className="b-ico">⚠️</span><span>{t('home.saveProblem')}</span></div>}
      </div>
      <nav className="quick" id="quick" ref={bar} aria-label={t('home.drinks')}>
        {recent.map((d) => tile(d, true))}{recent.length > 0 && q.length > 0 && <span className="qd-sep" aria-hidden="true" />}{q.map((d) => tile(d, false))}
        <button className="qd more" id="quick-more" onClick={() => openCatalog()}><span className="ic"><span className="circle">＋</span></span><span className="nm">{t('home.allDrinks')}</span></button>
      </nav>
    </section>
  );
}
