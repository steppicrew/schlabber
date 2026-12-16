// Sheets opened from the settings: goal, profile, restore, wipe, stop receiving from an app.
import { useEffect, useState, type JSX } from 'react';
import clsx from 'clsx';
import { MonthSelect } from '../components/common.tsx';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { fmt, liters, th } from '../lib/format.ts';
import * as push from '../push.ts';
import * as adx from '../adx.ts';
import * as health from '../health.ts';
import { closeSheet, openSheet, toast } from '../ui.ts';
import { SheetHead, backupFile } from './common.tsx';

/* ---------- goal */
export const openGoal = (): void => openSheet(<GoalSheet />);

function GoalSheet(): JSX.Element {
  const [g, setG] = useState(() => st.goalOn(st.today()));
  const rec = st.calcGoal(st.state().profile ?? { height: 170, weight: 65, born: new Date().getFullYear() - 28, bornMonth: 0, sex: 'w', activity: 1 });
  return (
    <>
      <SheetHead title={t('goal.title')} sub={t('goal.lead')} />
      <div className="stepper"><button onClick={() => setG(Math.min(6000, Math.max(500, g - 50)))}>−</button><output>{fmt(g)}<small> ml</small></output>
        <button onClick={() => setG(Math.min(6000, Math.max(500, g + 50)))}>+</button></div>
      <div className="chips">{[1500, 1800, 2000, 2200, 2500, 3000].map((v) => <button key={v} className={clsx('chip', g === v && 'on')} onClick={() => setG(v)}>{liters(v)}</button>)}
        <button className={clsx('chip', g === rec && 'on')} onClick={() => setG(rec)}>{t('goal.rec', { goal: liters(rec) })}</button></div>
      <div className="btns"><button className="btn" onClick={() => { st.setGoal(g); closeSheet(); toast(t('goal.new', { goal: liters(g) })); }}>{t('common.save')}</button></div>
    </>
  );
}

/* ---------- profile */
export const openProfile = (): void => openSheet(<ProfileSheet />);

type RangeKey = 'born' | 'height' | 'weight';
const unitOf = (k: RangeKey): string => (k === 'born' ? '' : k === 'height' ? ' cm' : ' kg');
const YEAR = new Date().getFullYear();

function ProfileSheet(): JSX.Element {
  const [p, setP] = useState<st.Profile>(() => ({ name: '', sex: 'w', born: YEAR - 28, bornMonth: 0, age: 28, height: 170, weight: 65, activity: 1, ...st.state().profile }));
  const set = (patch: Partial<st.Profile>): void => setP((x) => ({ ...x, ...patch }));
  const rec = st.calcGoal(p);
  // Android: weight and height can come from Health Connect (it has no date of birth)
  const [hc, setHc] = useState(false);
  useEffect(() => { void health.available().then(setHc); }, []);
  const fromHealth = async (): Promise<void> => {
    const r = await health.readBody();
    if (!r || (r.weight == null && r.height == null)) { toast(t('onboard.healthNone')); return; }
    set({ ...(r.weight != null && { weight: Math.min(200, Math.max(35, r.weight)) }), ...(r.height != null && { height: Math.min(220, Math.max(120, r.height)) }) });
    toast(t('onboard.healthGot', { what: [r.weight != null && `${r.weight} kg`, r.height != null && `${r.height} cm`].filter(Boolean).join(', ') }));
  };
  const saveProfile = (withGoal: boolean): void => {
    st.setProfile(p, withGoal ? st.calcGoal(p) : null);
    closeSheet();
    toast(t('common.saved'));
  };
  // each field says why it is asked (the same reasons as in the first-start questions)
  const ranges: [RangeKey, string, number, number, string][] = [['born', t('profile.born'), YEAR - 99, YEAR - 12, t('onboard.bornLead')],
    ['height', t('profile.height'), 120, 220, t('onboard.heightLead')], ['weight', t('profile.weight'), 35, 200, t('onboard.weightLead')]];
  return (
    <>
      <SheetHead title={t('profile.title')} />
      <label className="field"><span>{t('profile.name')}</span><input className="input" maxLength={30} value={p.name} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
        <small className="why">{t('onboard.nameLead')}</small></label>
      <div className="field"><span>{t('profile.sex')}</span><div className="chips">{(['w', 'm', 'd'] as const).map((k) => (
        <button key={k} className={clsx('chip', p.sex === k && 'on')} onClick={() => set({ sex: k })}>{t(`sex.${k}`)}</button>))}</div>
        <small className="why">{t('onboard.sexLead')}</small></div>
      {hc && <div className="btns"><button className="btn soft small" onClick={() => void fromHealth()}>{t('profile.fromHealth')}</button></div>}
      {ranges.map(([k, n, mn, mx, why]) => (
        <div key={k} className="field"><span>{n}: {p[k]}{unitOf(k)}</span>
          <input type="range" min={mn} max={mx} value={p[k]} aria-label={n}
            onChange={(e) => set({ [k]: +e.target.value })} />
          {k === 'born' && <MonthSelect value={p.bornMonth} onChange={(bornMonth) => set({ bornMonth })} />}
          <small className="why">{why}</small></div>
      ))}
      <div className="field"><span>{t('profile.activity')}</span><div className="chips">{[t('profile.act0'), t('profile.act1'), t('profile.act2')].map((n, i) => (
        <button key={i} className={clsx('chip', p.activity === i && 'on')} onClick={() => set({ activity: i })}>{n}</button>))}</div>
        <small className="why">{t('onboard.activityLead')}</small></div>
      <p className="preview" dangerouslySetInnerHTML={th('profile.rec', { goal: liters(rec) })} />
      <button className="btn" onClick={() => saveProfile(true)}>{t('profile.saveGoal')}</button>
      <button className="btn danger" onClick={() => saveProfile(false)}>{t('profile.saveOnly')}</button>
    </>
  );
}

/* ---------- restore */
export const openRestore = (): void => openSheet(<RestoreSheet />);

function RestoreSheet(): JSX.Element {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const run = (input: string): void => {
    try {
      const n = st.importBackup(input);
      closeSheet();
      toast(n ? t('restore.done', { n }) : t('restore.nothing'));
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <>
      <SheetHead title={t('restore.title')} sub={t('restore.lead')} />
      <label className="btn soft">{t('restore.file')}<input type="file" accept="application/json,.json" className="sr" onChange={(e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        if (f.size > st.MAX_IMPORT) { setMsg(t('errors.fileTooBig')); return; }
        void f.text().then(run);
      }} /></label>
      <div className="opt-title">{t('restore.orText')}</div>
      <textarea className="input" placeholder={'{"app":"schlabber", …}'} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="btns"><button className="btn" onClick={() => run(text)}>{t('restore.go')}</button></div>
      <p className="preview" hidden={!msg}>{msg}</p>
    </>
  );
}

/* ---------- wipe */
export const openWipe = (): void => openSheet(<WipeSheet />);

function WipeSheet(): JSX.Element {
  return (
    <div className="center"><h2 className="big-title">{t('wipe.title')}</h2>
      <p className="lead">{t('wipe.lead')}</p>
      <button className="btn" onClick={() => void backupFile()}>{t('wipe.backupFirst')}</button>
      <button className="btn danger" onClick={async () => { await push.disable().catch(() => {}); st.resetAll(); closeSheet(true); }}>{t('wipe.go')}</button></div>
  );
}

/* ---------- stop receiving from an app */
export const openAdxRevoke = (pkg: string, label: string): void => openSheet(<AdxRevokeSheet pkg={pkg} label={label} />);

function AdxRevokeSheet({ pkg, label }: { pkg: string; label: string }): JSX.Element {
  return (
    <div className="center"><h2 className="big-title">{t('adx.revokeTitle', { label })}</h2>
      <p className="lead">{t('adx.revokeLead', { label })}</p>
      <button className="btn danger" onClick={async () => { await adx.revoke(pkg).catch(() => {}); closeSheet(true); toast(t('adx.revoked', { label })); }}>{t('adx.revoke')}</button></div>
  );
}
