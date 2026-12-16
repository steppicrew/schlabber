import { useEffect, useState, type JSX } from 'react';
import clsx from 'clsx';
import { ANIMALS } from '../data.ts';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { fmt, liters, th } from '../lib/format.ts';
import { confetti } from '../lib/effects.ts';
import { AnimalView, MonthSelect } from '../components/common.tsx';
import { BackIcon } from '../components/icons.tsx';
import * as health from '../health.ts';
import * as push from '../push.ts';
import { go, onBack, toast } from '../ui.ts';
import { openRestore } from '../sheets/index.ts';

type StepId = 'hello' | 'name' | 'sex' | 'born' | 'health' | 'height' | 'weight' | 'activity' | 'day' | 'remind' | 'goal';
/** The questions in order; Health Connect only where it is installed, reminders only where they work. */
const stepList = (hc: boolean, remind: boolean): StepId[] => [
  'hello', 'name', 'sex', 'born', ...(hc ? ['health' as const] : []), 'height', 'weight', 'activity', 'day', ...(remind ? ['remind' as const] : []), 'goal',
];
type Draft = Omit<st.Profile, 'sex'> & { sex: st.Sex | null };
type RangeKey = 'born' | 'height' | 'weight';
const YEAR = new Date().getFullYear();

/** The first-start questions: name, sex, year of birth, (weight and height from Health Connect), height, weight,
 *  activity, when the day starts, (reminders), then the daily goal. Each says why it is asked. */
export function Onboard(): JSX.Element {
  const [step, setStep] = useState(0);
  const [hc, setHc] = useState(false);
  const steps = stepList(hc, push.pushState() === 'ok');
  const id = steps[step] ?? 'goal';
  const last = step === steps.length - 1;
  // checked once at the start, before the user gets past the first questions
  useEffect(() => { void health.available().then(setHc); }, []);
  const settings = st.useData((x) => x.data.settings);
  const [hcNote, setHcNote] = useState('');
  const [busy, setBusy] = useState(false);
  const hcOn = health.useHealth((x) => x.on);
  const [p, setP] = useState<Draft>({ name: '', sex: null, born: YEAR - 28, bornMonth: 0, age: 28, height: 170, weight: 65, activity: 1 });
  const [goal, setGoal] = useState<number | null>(null);
  const [filled, setFilled] = useState(false);   // the cat on the first page fills up shortly after showing
  const set = (patch: Partial<Draft>): void => setP((x) => ({ ...x, ...patch }));

  useEffect(() => {
    if (id !== 'hello') return;
    const timer = setTimeout(() => setFilled(true), 300);
    return () => { clearTimeout(timer); setFilled(false); };
  }, [id]);

  // Android's back button goes one question back; on the first page it puts the app away
  useEffect(() => onBack(() => { if (step === 0) return false; setStep(step - 1); return true; }), [step]);

  const rec = st.calcGoal({ ...p, sex: p.sex ?? 'd' });
  const shownGoal = goal ?? rec;
  const ok = id === 'sex' ? !!p.sex : true;   // the name may stay empty

  const next = (): void => {
    if (!last) { setStep(step + 1); if (step + 1 === steps.length - 1) setGoal(null); return; }
    st.setProfile({ ...p, sex: p.sex ?? undefined, name: p.name.trim() }, shownGoal);
    go('home');
    confetti(50);
  };

  const range = (k: RangeKey, mn: number, mx: number, unit: string): JSX.Element => (
    <>
      <div className="bigval"><span id="ob-v">{p[k]}</span>{unit && <small> {unit}</small>}</div>
      <div className="stepper"><button onClick={() => set({ [k]: Math.min(mx, Math.max(mn, p[k] - 1)) })}>−</button>
        <input type="range" min={mn} max={mx} value={p[k]} id="ob-range" aria-label={unit} onChange={(e) => set({ [k]: +e.target.value })} />
        <button onClick={() => set({ [k]: Math.min(mx, Math.max(mn, p[k] + 1)) })}>+</button></div>
    </>
  );

  // Health Connect: take over weight and height (it has no date of birth), and optionally write the drinks there
  const fromHealth = async (): Promise<void> => {
    setBusy(true);
    const r = await health.readBody();
    setBusy(false);
    if (!r || (r.weight == null && r.height == null)) { setHcNote(t('onboard.healthNone')); return; }
    set({ ...(r.weight != null && { weight: Math.min(200, Math.max(35, r.weight)) }), ...(r.height != null && { height: Math.min(220, Math.max(120, r.height)) }) });
    setHcNote(t('onboard.healthGot', { what: [r.weight != null && `${r.weight} kg`, r.height != null && `${r.height} cm`].filter(Boolean).join(', ') }));
  };
  const hcWrite = async (on: boolean): Promise<void> => {
    setBusy(true);
    if (on) { if (!(await health.enable())) toast(t('health.denied')); } else health.disable();
    setBusy(false);
  };
  // reminders: switching on asks for the notification permission right here
  const remind = async (on: boolean): Promise<void> => {
    setBusy(true);
    try { if (on) await push.enable(); else await push.disable(); }
    catch (err) { toast(err instanceof Error ? err.message : String(err), null, 6000); }
    setBusy(false);
  };
  const setPushHour = (k: 'from' | 'to', h: number): void => { st.setPush({ [k]: h }); push.sync(true).catch(() => {}); };
  const hours = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  let body: JSX.Element;
  switch (id) {
    case 'hello': body = <>
      <AnimalView id="ob-animal" className="hero-animal" animal={ANIMALS[0]!} frac={filled ? 0.6 : 0} animate />
      <h1>{t('onboard.hello')}</h1><p className="lead">{t('onboard.helloLead')}</p>
      <p className="lead"><button className="link" onClick={openRestore}>{t('onboard.restore')}</button></p></>; break;
    case 'name': body = <>
      <h1>{t('onboard.name')}</h1><p className="lead">{t('onboard.nameLead')}</p>
      <input className="input name-input" id="ob-name" maxLength={30} value={p.name} placeholder={t('onboard.namePh')} autoComplete="given-name" autoFocus
        onChange={(e) => set({ name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') next(); }} /></>; break;
    case 'sex': body = <>
      <h1>{t('onboard.sex')}</h1><p className="lead">{t('onboard.sexLead')}</p>
      <div className="choice">{([['w', '👩'], ['m', '👨'], ['d', '🧑']] as const).map(([k, e]) => (
        <button key={k} className={clsx(p.sex === k && 'on')} onClick={() => set({ sex: k })}><span className="emo">{e}</span>{t(`sex.${k}`)}</button>))}</div></>; break;
    case 'born': body = <><h1>{t('onboard.born')}</h1><p className="lead">{t('onboard.bornLead')}</p>{range('born', YEAR - 99, YEAR - 12, '')}
      <MonthSelect value={p.bornMonth} onChange={(bornMonth) => set({ bornMonth })} /></>; break;
    case 'health': body = <>
      <h1>{t('onboard.health')}</h1><p className="lead">{t('onboard.healthLead')}</p>
      <div className="btns"><button className="btn soft" disabled={busy} onClick={() => void fromHealth()}>{t('onboard.healthRead')}</button></div>
      {hcNote && <p className="lead ob-note">{hcNote}</p>}
      <label className="set-row ob-row"><span className="grow"><span className="t">{t('onboard.healthWrite')}</span><span className="s">{t('onboard.healthWriteSub')}</span></span>
        <input type="checkbox" className="toggle" checked={hcOn} disabled={busy} onChange={(e) => void hcWrite(e.target.checked)} /></label></>; break;
    case 'height': body = <><h1>{t('onboard.height')}</h1><p className="lead">{t('onboard.heightLead')}</p>{range('height', 120, 220, 'cm')}</>; break;
    case 'weight': body = <><h1>{t('onboard.weight')}</h1><p className="lead">{t('onboard.weightLead')}</p>{range('weight', 35, 200, 'kg')}</>; break;
    case 'activity': body = <>
      <h1>{t('onboard.activity')}</h1><p className="lead">{t('onboard.activityLead')}</p>
      <div className="choice">{(['🛋️', '🚶', '🏃'] as const).map((e, i) => (
        <button key={i} className={clsx(p.activity === i && 'on')} onClick={() => set({ activity: i })}><span className="emo">{e}</span>
          <span>{t(`onboard.act${i}`)}<small>{t(`onboard.act${i}s`)}</small></span></button>))}</div></>; break;
    case 'day': body = <>
      <h1>{t('onboard.day')}</h1><p className="lead">{t('onboard.dayLead')}</p>
      <div className="choice hours">{[0, 1, 2, 3, 4, 5].map((h) => (
        <button key={h} className={clsx(settings.dayStart === h && 'on')} onClick={() => st.setSetting('dayStart', h)}>{h}:00</button>))}</div></>; break;
    case 'remind': body = <>
      <h1>{t('onboard.remind')}</h1><p className="lead">{t('onboard.remindLead')}</p>
      <div className="choice">
        <button className={clsx(settings.push.on && 'on')} disabled={busy} onClick={() => void remind(true)}><span className="emo">🔔</span>{t('onboard.remindYes')}</button>
        <button className={clsx(!settings.push.on && 'on')} disabled={busy} onClick={() => void remind(false)}><span className="emo">🔕</span>{t('onboard.remindNo')}</button></div>
      {settings.push.on && <div className="ob-hours">
        <label>{t('remind.from')} <select className="input" value={settings.push.from} onChange={(e) => setPushHour('from', +e.target.value)}>{hours(5, 14).map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label>
        <label>{t('remind.to')} <select className="input" value={settings.push.to} onChange={(e) => setPushHour('to', +e.target.value)}>{hours(15, 23).map((h) => <option key={h} value={h}>{h}:00</option>)}</select></label></div>}</>; break;
    case 'goal': body = <>
      <h1>{p.name ? t('onboard.goalNamed', { name: p.name }) : t('onboard.goal')}</h1>
      <div className="bigval">{liters(shownGoal)}</div>
      <div className="stepper"><button onClick={() => setGoal(Math.min(5000, Math.max(1000, shownGoal - 50)))}>−</button><span className="lead">{fmt(shownGoal)} ml</span>
        <button onClick={() => setGoal(Math.min(5000, Math.max(1000, shownGoal + 50)))}>+</button></div>
      <div className="explain" dangerouslySetInnerHTML={th('onboard.explain', { weight: p.weight, height: p.height, age: st.ageOn(p, st.today()), perKg: st.perKgFor(st.ageOn(p, st.today())) })} /></>;
  }

  return (
    <section className="view"><div className="ob">
      <div className="dots">{Array.from({ length: steps.length }, (_, i) => <i key={i} className={clsx(i <= step && 'on')} />)}</div>
      <div className="body" key={step}>{body}</div>
      <div className="foot">{step > 0 && <button className="btn ghost" onClick={() => setStep(Math.max(0, step - 1))} aria-label={t('common.back')}><BackIcon /></button>}
        <button className="btn" onClick={next} disabled={!ok}>{step === 0 ? t('onboard.start') : last ? t('onboard.done') : t('common.next')}</button></div>
    </div></section>
  );
}
