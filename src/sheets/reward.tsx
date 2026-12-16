// The gift: opening it unlocks a random animal (or a trophy once all are collected).
import { useEffect, useState, type JSX } from 'react';
import clsx from 'clsx';
import { ANIMALS, animalById } from '../data.ts';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { blub, confetti } from '../lib/effects.ts';
import { AnimalView } from '../components/common.tsx';
import { GiftIcon } from '../components/icons.tsx';
import { closeSheet, go, openSheet } from '../ui.ts';
import { shareAnimal } from './share.ts';

export function openReward(): void {
  if (st.pendingRewards() < 1) return;
  openSheet(<RewardSheet />);
}

/** Uses an animal and goes home (from the reveal here and from the zoo). */
export function chooseAnimal(id: string): void {
  st.setActiveAnimal(id);
  closeSheet(true);
  go('home');
}

type Phase = { at: 'gift' } | { at: 'opening'; id: string | null } | { at: 'trophy' } | { at: 'reveal'; id: string };

function RewardSheet(): JSX.Element {
  const [phase, setPhase] = useState<Phase>({ at: 'gift' });

  const open = (): void => {
    if (phase.at !== 'gift') return;
    const res = st.claimRandomReward();   // claimed right away, so closing the sheet loses nothing
    if (!res.ok) return;
    setPhase({ at: 'opening', id: res.id });
    confetti(70); blub(st.state().settings.sound, true);
  };

  useEffect(() => {
    if (phase.at !== 'opening') return;
    const timer = setTimeout(() => setPhase(phase.id ? { at: 'reveal', id: phase.id } : { at: 'trophy' }), 900);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase.at === 'trophy') {
    return (
      <div className="reveal"><h2 className="big-title">{t('reward.trophy')}</h2>
        <p className="lead">{t('reward.trophyLead', { n: ANIMALS.length })}</p>
        <button className="btn" onClick={() => closeSheet()}>{t('reward.keepGoing')}</button></div>
    );
  }
  if (phase.at === 'reveal') return <Reveal id={phase.id} />;
  return (
    <div className="center"><h2 className="big-title">{t('reward.title')}</h2>
      <p className="lead">{t('reward.lead')}</p>
      <div className="gift-stage"><button onClick={open} aria-label={t('reward.open')}><GiftIcon open={phase.at === 'opening'} /></button></div></div>
  );
}

/** The new animal: a mystery first, then it fills with water, then its name. */
function Reveal({ id }: { id: string }): JSX.Element {
  const a = animalById(id);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t1 = setTimeout(() => setStep(1), 900);
    const t2 = setTimeout(() => { setStep(2); confetti(60); blub(st.state().settings.sound, true); }, 2300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  return (
    <div className="reveal">
      <AnimalView id="rev" className={clsx('mystery', step >= 1 && 'show')} animal={a} frac={step >= 1 ? 0.7 : 0} happy animate />
      <h2 className="big-title" id="rev-t">{step >= 2 ? t('reward.hello', { name: a.name }) : t('reward.who')}</h2>
      <p className="lead" id="rev-d">{step >= 2 ? t('reward.new', { desc: a.desc }) : t('reward.soon')}</p>
      <div id="rev-b" className={clsx('rev-b', step >= 2 && 'show')}>
        <button className="btn" onClick={() => chooseAnimal(a.id)}>{t('reward.use')}</button>
        <button className="btn soft" onClick={() => void shareAnimal(a.id)}>{t('share.button')}</button>
        <button className="btn danger" onClick={() => closeSheet()}>{t('reward.later')}</button></div>
    </div>
  );
}
