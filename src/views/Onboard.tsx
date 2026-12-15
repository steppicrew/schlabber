import { useEffect, useState, type JSX } from 'react';
import clsx from 'clsx';
import { ANIMALS } from '../data.ts';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { fmt, liters, th } from '../lib/format.ts';
import { confetti } from '../lib/effects.ts';
import { AnimalView } from '../components/common.tsx';
import { BackIcon } from '../components/icons.tsx';
import { go } from '../ui.ts';

const STEPS = 8;
type Draft = Omit<st.Profile, 'sex'> & { sex: st.Sex | null };
type RangeKey = 'age' | 'height' | 'weight';

/** The first-start questions: name, sex, age, height, weight, activity, then the daily goal. */
export function Onboard(): JSX.Element {
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Draft>({ name: '', sex: null, age: 28, height: 170, weight: 65, activity: 1 });
  const [goal, setGoal] = useState<number | null>(null);
  const [filled, setFilled] = useState(false);   // the cat on the first page fills up shortly after showing
  const set = (patch: Partial<Draft>): void => setP((x) => ({ ...x, ...patch }));

  useEffect(() => {
    if (step !== 0) return;
    const timer = setTimeout(() => setFilled(true), 300);
    return () => { clearTimeout(timer); setFilled(false); };
  }, [step]);

  const rec = st.calcGoal({ ...p, sex: p.sex ?? 'd' });
  const shownGoal = goal ?? rec;
  const ok = step === 1 ? p.name.trim().length > 0 : step === 2 ? !!p.sex : true;

  const next = (): void => {
    if (step < STEPS - 1) { setStep(step + 1); if (step + 1 === STEPS - 1) setGoal(null); return; }
    st.setProfile({ ...p, sex: p.sex ?? undefined, name: p.name.trim() }, shownGoal);
    go('home');
    confetti(50);
  };

  const range = (k: RangeKey, mn: number, mx: number, unit: string): JSX.Element => (
    <>
      <div className="bigval"><span id="ob-v">{p[k]}</span><small> {unit}</small></div>
      <div className="stepper"><button onClick={() => set({ [k]: Math.min(mx, Math.max(mn, p[k] - 1)) })}>−</button>
        <input type="range" min={mn} max={mx} value={p[k]} id="ob-range" aria-label={unit} onChange={(e) => set({ [k]: +e.target.value })} />
        <button onClick={() => set({ [k]: Math.min(mx, Math.max(mn, p[k] + 1)) })}>+</button></div>
    </>
  );

  let body: JSX.Element;
  switch (step) {
    case 0: body = <>
      <AnimalView id="ob-animal" className="hero-animal" animal={ANIMALS[0]!} frac={filled ? 0.6 : 0} animate />
      <h1>{t('onboard.hello')}</h1><p className="lead">{t('onboard.helloLead')}</p></>; break;
    case 1: body = <>
      <h1>{t('onboard.name')}</h1><p className="lead">{t('onboard.nameLead')}</p>
      <input className="input name-input" id="ob-name" maxLength={30} value={p.name} placeholder={t('onboard.namePh')} autoComplete="given-name" autoFocus
        onChange={(e) => set({ name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && p.name.trim()) next(); }} /></>; break;
    case 2: body = <>
      <h1>{t('onboard.sex')}</h1><p className="lead">{t('onboard.sexLead')}</p>
      <div className="choice">{([['w', '👩'], ['m', '👨'], ['d', '🧑']] as const).map(([k, e]) => (
        <button key={k} className={clsx(p.sex === k && 'on')} onClick={() => set({ sex: k })}><span className="emo">{e}</span>{t(`sex.${k}`)}</button>))}</div></>; break;
    case 3: body = <><h1>{t('onboard.age')}</h1>{range('age', 12, 99, t('unit.years'))}</>; break;
    case 4: body = <><h1>{t('onboard.height')}</h1>{range('height', 120, 220, 'cm')}</>; break;
    case 5: body = <><h1>{t('onboard.weight')}</h1>{range('weight', 35, 200, 'kg')}</>; break;
    case 6: body = <>
      <h1>{t('onboard.activity')}</h1><p className="lead">{t('onboard.activityLead')}</p>
      <div className="choice">{(['🛋️', '🚶', '🏃'] as const).map((e, i) => (
        <button key={i} className={clsx(p.activity === i && 'on')} onClick={() => set({ activity: i })}><span className="emo">{e}</span>
          <span>{t(`onboard.act${i}`)}<small>{t(`onboard.act${i}s`)}</small></span></button>))}</div></>; break;
    default: body = <>
      <h1>{p.name ? t('onboard.goalNamed', { name: p.name }) : t('onboard.goal')}</h1>
      <div className="bigval">{liters(shownGoal)}</div>
      <div className="stepper"><button onClick={() => setGoal(Math.min(5000, Math.max(1000, shownGoal - 50)))}>−</button><span className="lead">{fmt(shownGoal)} ml</span>
        <button onClick={() => setGoal(Math.min(5000, Math.max(1000, shownGoal + 50)))}>+</button></div>
      <div className="explain" dangerouslySetInnerHTML={th('onboard.explain', { weight: p.weight, height: p.height, age: p.age, perKg: p.age < 30 ? 30 : p.age <= 55 ? 28 : 26 })} /></>;
  }

  return (
    <section className="view"><div className="ob">
      <div className="dots">{Array.from({ length: STEPS }, (_, i) => <i key={i} className={clsx(i <= step && 'on')} />)}</div>
      <div className="body" key={step}>{body}</div>
      <div className="foot">{step > 0 && <button className="btn ghost" onClick={() => setStep(Math.max(0, step - 1))} aria-label={t('common.back')}><BackIcon /></button>}
        <button className="btn" onClick={next} disabled={!ok}>{step === 0 ? t('onboard.start') : step === STEPS - 1 ? t('onboard.done') : t('common.next')}</button></div>
    </div></section>
  );
}
