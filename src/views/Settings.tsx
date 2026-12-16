import { Fragment, useEffect, useState, type JSX, type ReactNode } from 'react';
import clsx from 'clsx';
import { ANIMALS } from '../data.ts';
import * as st from '../store.ts';
import { LANG_NAMES, LANGS, locale, t, type Lang } from '../i18n/index.ts';
import { liters } from '../lib/format.ts';
import * as push from '../push.ts';
import * as pro from '../pro.ts';
import * as adx from '../adx.ts';
import * as health from '../health.ts';
import { HealthCard } from './HealthCard.tsx';
import { isNative } from '../native.ts';
import { CONFIG } from '../generated/config.ts';
import { TopBar } from '../components/common.tsx';
import { go, toast } from '../ui.ts';
import { lastBackupText, openAdxRevoke, openBackup, openExport, openGoal, openProfile, openRecommend, openRestore, openWipe } from '../sheets/index.ts';
import { startTour } from '../components/Tour.tsx';


export function Settings(): JSX.Element {
  const unlocked = pro.usePro((x) => x.unlocked);
  st.useData((s) => s.rev);
  const s = st.state();
  const p = s.profile;
  const act = p && [0, 1, 2].includes(p.activity) ? t(`activity.${p.activity}`) : '';
  return (
    <section className="view">
      <TopBar title={t('settings.title')} />
      <div className="scroll">
        <div className="sec-title">{t('settings.you')}</div>
        <div className="card">
          <button className="set-row" onClick={openProfile}><span className="grow"><span className="t">{p?.name || t('settings.profile')}</span>
            <span className="s">{t('settings.profileSub', { sex: p?.sex ? t(`sex.${p.sex}`) : '', age: p?.age, height: p?.height, weight: p?.weight, act })}</span></span><span className="chev">›</span></button>
          <button className="set-row" onClick={openGoal}><span className="grow"><span className="t">{t('settings.goal')}</span>
            <span className="s">{t('settings.goalSub', { goal: p ? liters(st.calcGoal(p)) : '' })}</span></span><span className="val">{liters(st.goalOn(st.today()))}</span><span className="chev">›</span></button>
        </div>
        <div className="sec-title">{t('settings.app')}</div>
        <div className="card">
          <button className="set-row" onClick={() => go('drinks')}><span className="grow"><span className="t">{t('settings.drinks')}</span><span className="s">{t('settings.drinksSub')}</span></span><span className="chev">›</span></button>
          <button className="set-row" onClick={() => { go('home'); startTour(); }}><span className="grow"><span className="t">{t('settings.tour')}</span><span className="s">{t('settings.tourSub')}</span></span><span className="chev">›</span></button>
          <button className="set-row" onClick={openRecommend}><span className="grow"><span className="t">{t('recommend.title')}</span><span className="s">{t('recommend.sub')}</span></span><span className="chev">›</span></button>
          <button className="set-row" onClick={() => go('animals')}><span className="grow"><span className="t">{t('settings.animals')}</span><span className="s">{t('settings.animalsSub', { n: s.animals.unlocked.length, total: ANIMALS.length })}</span></span><span className="chev">›</span></button>
          <label className="set-row"><span className="grow"><span className="t">{t('settings.dayStart')}</span><span className="s">{t('settings.dayStartSub')}</span></span>
            <select className="input" value={s.settings.dayStart} onChange={(e) => st.setSetting('dayStart', +e.target.value)}>{[0, 1, 2, 3, 4, 5].map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label>
          <label className="set-row"><span className="grow"><span className="t">{t('settings.sound')}</span><span className="s">{t('settings.soundSub')}</span></span>
            <input type="checkbox" className="toggle" checked={s.settings.sound} onChange={(e) => st.setSetting('sound', e.target.checked)} /></label>
          <label className="set-row"><span className="grow"><span className="t">{t('settings.lang')}</span></span>
            <select className="input" value={s.settings.lang} onChange={(e) => st.setSetting('lang', e.target.value as Lang | '')}>
              {(['', ...LANGS] as const).map((l) => <option key={l} value={l}>{l ? LANG_NAMES[l] : t('settings.langSystem')}</option>)}</select></label>
        </div>
        {isNative() && <><div className="sec-title">{t('settings.otherApps')}</div><div className="card"><AdxCard /></div></>}
        {health.supported() && <><div className="sec-title">{t('settings.health')}</div><div className="card"><HealthCard /></div></>}
        <div className="sec-title">{t('settings.reminders')}</div>
        <div className="card"><ReminderCard p={s.settings.push} /></div>
        <div className="sec-title">{t('settings.data')}</div>
        <div className="card">
          <p>{t('settings.dataLead')}{lastBackupText(s.settings.lastBackup)}</p>
          <div className="btns"><button className="btn soft small" onClick={openBackup}>{t('settings.backup')}</button>
            <button className="btn soft small" onClick={openExport}>{t('settings.export')}{unlocked ? '' : ' · Pro'}</button></div>
          <div className="btns"><button className="btn ghost small" onClick={openRestore}>{t('settings.restore')}</button></div>
          <div className="btns"><button className="btn danger small" onClick={openWipe}>{t('settings.wipe')}</button></div>
        </div>
        <p className="foot-note">{t('settings.foot1', { n: s.entries.length })}<br />{t('settings.foot2')}<br />{t('settings.by')}{' '}
          <a className="link" href="https://github.com/zissis2019" target="_blank" rel="noopener noreferrer">zissis2019</a> · <a className="link" href={`${CONFIG.website}${locale()}.html`} target="_blank" rel="noopener noreferrer">{t('recommend.website')}</a> · <a className="link" href={`${CONFIG.privacy}${locale()}.html`} target="_blank" rel="noopener noreferrer">{t('settings.privacy')}</a> · <a className="link" href={`mailto:${CONFIG.contact}`}>{t('settings.contact')}</a></p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ reminders */
function ReminderCard({ p }: { p: st.PushSettings }): JSX.Element {
  const [busy, setBusy] = useState(false);
  const state = push.pushState();
  const note = <p className="small-note">{t(isNative() ? 'remind.noteNative' : 'remind.noteWeb')}</p>;
  if (state === 'needs-homescreen') return <p>{t('remind.homescreen')}</p>;
  if (state === 'unsupported') return <p>{t('remind.unsupported')}</p>;
  if (state === 'denied' && !p.on) return <p>{t('remind.denied')}</p>;

  const toggle = async (on: boolean): Promise<void> => {
    setBusy(true);
    try {
      if (on) { await push.enable(); toast(t('settings.remindersOn')); } else { await push.disable(); toast(t('settings.remindersOff')); }
    } catch (err) {
      if (on) await push.disable().catch(() => {});
      toast(err instanceof Error ? err.message : String(err), null, 6000);
    }
    setBusy(false);
  };
  const change = (k: 'from' | 'to' | 'every', v: number): void => {
    st.setPush({ [k]: v });
    push.sync(true).then(() => toast(t('common.saved'))).catch(() => toast(t('settings.savedOffline')));
  };
  const test = async (): Promise<void> => {
    setBusy(true);
    try { await push.sync(true); await push.sendTest(); toast(t('remind.testSent')); }
    catch (err) { toast((err instanceof Error && err.message) || t('common.failed'), null, 6000); }
    setBusy(false);
  };
  const opt = (k: 'from' | 'to' | 'every', vals: number[], label: (v: number) => string): JSX.Element => (
    <select className="input" value={p[k]} aria-label={k} onChange={(e) => change(k, +e.target.value)}>{vals.map((v) => <option key={v} value={v}>{label(v)}</option>)}</select>
  );
  const hours = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  return (
    <>
      <label className="set-row"><span className="grow"><span className="t">{t('remind.toggle')}</span><span className="s">{t('remind.toggleSub')}</span></span>
        <input type="checkbox" className="toggle" checked={p.on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} /></label>
      {p.on && <>
        <div className="set-row"><span className="grow"><span className="t">{t('remind.from')}</span></span>{opt('from', hours(5, 14), (h) => `${h}:00`)}</div>
        <div className="set-row"><span className="grow"><span className="t">{t('remind.to')}</span></span>{opt('to', hours(15, 23), (h) => `${h}:00`)}</div>
        <div className="set-row"><span className="grow"><span className="t">{t('remind.every')}</span></span>{opt('every', [60, 90, 120, 180], (m) => (m === 90 ? t('remind.h90') : t('remind.hours', { n: m / 60 })))}</div>
        <div className="btns"><button className="btn soft small" disabled={busy} onClick={() => void test()}>{t('remind.test')}</button></div>
        <PowerHint />
      </>}
      {note}
    </>
  );
}

/** Makers whose battery saving is known to hold reminders back (dontkillmyapp.com). */
const STRICT_MAKERS = ['xiaomi', 'redmi', 'poco', 'huawei', 'honor', 'samsung', 'oneplus', 'oppo', 'realme', 'vivo', 'meizu', 'asus', 'tecno', 'infinix'];

/** Android app: a hint while battery saving may hold the reminders back, with a way to Schlabber's app settings. */
function PowerHint(): JSX.Element | null {
  const [hold, setHold] = useState(false);
  useEffect(() => {
    let live = true;
    const check = (): void => {
      push.power().then((s) => {
        if (live) setHold(!!s && (s.restricted || (s.optimized && STRICT_MAKERS.includes(s.maker))));
      }).catch(() => {});
    };
    check();
    const back = (): void => { if (!document.hidden) check(); };   // after a visit to the settings
    document.addEventListener('visibilitychange', back);
    return () => { live = false; document.removeEventListener('visibilitychange', back); };
  }, []);
  if (!hold) return null;
  return (
    <div className="small-note warn">
      <p>{t('remind.battery')}</p>
      <div className="btns"><button className="btn soft small" onClick={() => void push.openAppSettings().catch(() => {})}>{t('remind.batteryOpen')} ➔</button></div>
    </div>
  );
}

/* ------------------------------------------------------------------ other apps (ADX) */
/** Apps that send drinks to Schlabber, what each of their drinks counts as here, and apps Schlabber sends to. */
function AdxCard(): JSX.Element {
  return <><h3>{t('adx.receiveFrom')}</h3><AdxSenders /><h3 className="adx-h">{t('adx.sendTo')}</h3><AdxTargets /></>;
}

const TARGET_STATES = ['CONNECTED', 'NEEDS_RECONNECT', 'WAITING_FOR_APPROVAL', 'UNSUPPORTED_VERSION', 'NOT_INSTALLED', 'REVOKED', 'DISCONNECTED'];
const targetState = (state: string): string => (TARGET_STATES.includes(state) ? t(`adx.state.${state}`) : state);
const errText = (err: unknown, fallback: string): string => (err instanceof Error && err.message) || fallback;

async function adxBackfill(pkg: string): Promise<void> {
  try {
    const n = await adx.backfill(pkg);
    toast(n ? t('adx.backfillQueued') : t('adx.backfillNone'));
  } catch (err) { toast(errText(err, t('common.failed')), null, 6000); }
}

interface TargetRow { packageName: string; label: string; state: string; queued: number; supported?: boolean }

/** Apps Schlabber can send to: installed receivers and earlier targets, else a suggestion. */
function AdxTargets(): JSX.Element {
  const targets = adx.useAdx((s) => s.targets);
  const receivers = adx.useAdx((s) => s.receivers);
  const [busy, setBusy] = useState('');
  const rows = new Map<string, TargetRow>(receivers.filter((r) => !adx.isSelf(r.packageName)).map((r) => [r.packageName, { ...r, state: 'DISCONNECTED', queued: 0 }]));
  for (const x of targets) {
    const had = rows.get(x.packageName);
    if (x.state !== 'DISCONNECTED' || had) rows.set(x.packageName, { ...had, ...x, label: x.label || had?.label || x.packageName });
  }
  if (!rows.size) {
    return <p>{t('adx.suggest')} {adx.KNOWN_RECEIVERS.map((k) => <Fragment key={k.packageName}><a className="link" href={`market://details?id=${k.packageName}`}>{k.label}</a> ({t(k.aboutKey)})</Fragment>)}.</p>;
  }
  const connect = async (pkg: string): Promise<void> => {
    setBusy(pkg);
    try {
      const x = await adx.connect(pkg);
      if (x.state === 'CONNECTED') toast(t('adx.connected'), st.state().entries.length ? { label: t('adx.backfill'), fn: () => void adxBackfill(x.packageName) } : null, 8000);
      else if (x.state !== 'DISCONNECTED') toast(targetState(x.state));
    } catch (err) { toast(errText(err, t('adx.connectFailed')), null, 6000); }
    setBusy('');
  };
  const stop = async (pkg: string): Promise<void> => { await adx.stopSending(pkg).catch(() => {}); toast(t('adx.stopped')); };
  const list = [...rows.values()];
  const isOn = (r: TargetRow): boolean => r.state !== 'DISCONNECTED' && r.state !== 'REVOKED';
  const on = list.filter(isOn).length;
  return (
    <Fold id="targets" label={t('adx.targetsFold', { on, off: list.length - on })}>{list.map((r) => {
      const waiting = isOn(r) && r.queued > 0 ? t('adx.waiting', { n: r.queued }) : '';
      return (
        <div key={r.packageName} className="set-row adx-target"><span className="grow"><span className="t">{r.label}</span><span className="s">{targetState(r.state)}{waiting}</span></span>
          {isOn(r) ? <>
            {r.state === 'CONNECTED'
              ? <button className="btn soft small" onClick={() => void adxBackfill(r.packageName)}>{t('adx.backfill')}</button>
              : <button className="btn soft small" disabled={busy === r.packageName} onClick={() => void connect(r.packageName)}>{t('adx.reconnect')}</button>}
            <button className="btn ghost small" onClick={() => void stop(r.packageName)}>{t('adx.off')}</button>
          </> : <button className="btn soft small" onClick={() => void connect(r.packageName)} disabled={r.supported === false || busy === r.packageName}>{t('adx.connect')}</button>}</div>
      );
    })}</Fold>
  );
}

function AdxSenders(): JSX.Element {
  const list = adx.useAdx((s) => s.senders);
  if (!list.length) return <p>{t('adx.sendersEmpty')}</p>;
  const drinks = st.allDrinks();
  const entries = st.state().entries;
  return (
    <>{list.map((sender) => {
      const on = sender.state === 'APPROVED';
      const rows = sender.streams.filter((x) => x.accepted).flatMap((stream) => {
        const subs = new Map<string, string>(stream.subs.map((x) => [x.key, x.label || x.key]));
        for (const e of entries) if (e.src && e.src.a === sender.packageName && e.src.s === stream.key && !subs.has(e.src.u || '')) subs.set(e.src.u || '', adx.subLabel(stream, e.src.u));
        if (!subs.size) subs.set('', stream.name);
        return [...subs].map(([sub, label]) => <AdxMapRow key={`${stream.key}|${sub}`} pkg={sender.packageName} stream={stream} sub={sub} label={label} drinks={drinks} />);
      });
      return (
        <Fragment key={sender.packageName}>
          <div className="set-row"><span className="grow"><span className="t">{sender.label}</span><span className="s">{on ? t('adx.senderOn') : t('adx.senderOff')}</span></span>
            {on && <button className="btn ghost small adx-revoke" onClick={() => openAdxRevoke(sender.packageName, sender.label)}>{t('adx.revoke')}</button>}</div>
          {rows.length > 0 && <Fold id={`map-${sender.packageName}`} label={t('adx.mapFold', { n: rows.length })}>{rows}</Fold>}
        </Fragment>
      );
    })}</>
  );
}

/** A list folded away behind one summary row (closed at first): set once, it would be noise among the settings. */
function Fold({ id, label, children }: { id: string; label: string; children: ReactNode }): JSX.Element {
  const [open, setOpen] = useState(false);
  const domId = `fold-${id.replace(/\W/g, '-')}`;
  return (
    <>
      <button className="set-row adx-fold" aria-expanded={open} aria-controls={domId} onClick={() => setOpen(!open)}>
        <span className="grow"><span className="t">{label}</span></span><span className={clsx('chev', open && 'open')}>›</span></button>
      <div id={domId} hidden={!open}>{children}</div>
    </>
  );
}

/** What one of a sender's drinks counts as: a Schlabber drink and an amount. */
function AdxMapRow({ pkg, stream, sub, label, drinks }: { pkg: string; stream: adx.SenderStream; sub: string; label: string; drinks: st.Drink[] }): JSX.Element {
  const m = adx.mappingFor(pkg, stream.key, sub);
  const [mlText, setMlText] = useState(String(m.ml));
  const save = (d: string, ml: number): void => {
    st.setAdxMap(pkg, stream.key, sub, { d, ml });
    setMlText(String(adx.mappingFor(pkg, stream.key, sub).ml));
    toast(t('adx.mapSaved'));
  };
  return (
    <div className="set-row adx-row"><span className="grow"><span className="t">{label}</span>{label === stream.name ? null : <span className="s">{stream.name}</span>}</span>
      {/* a new drink starts with its usual glass */}
      <select className="input" value={m.d} aria-label={t('adx.drinkAria')} onChange={(e) => save(e.target.value, st.drink(e.target.value)?.ml || +mlText)}>
        {drinks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <input className="input adx-ml" type="number" inputMode="numeric" min="10" max="2000" step="10" value={mlText} aria-label={t('adx.mlAria')}
        onChange={(e) => setMlText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={() => { if (+mlText !== m.ml) save(m.d, +mlText); }} /><span className="s">ml</span></div>
  );
}
