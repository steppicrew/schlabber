import { useEffect, useState, type CSSProperties, type JSX } from 'react';
import clsx from 'clsx';
import { ANIMALS } from '../data.ts';
import * as st from '../store.ts';
import { t } from '../i18n/index.ts';
import { th } from '../lib/format.ts';
import { AnimalView, TopBar } from '../components/common.tsx';
import { LockIcon } from '../components/icons.tsx';
import { toast } from '../ui.ts';
import { chooseAnimal, openReward } from '../sheets/index.ts';

/** Fills up to the streak's progress one frame after showing, so the bar grows. */
function Progress({ pct }: { pct: number }): JSX.Element {
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(pct));
    return () => cancelAnimationFrame(raf);
  }, [pct]);
  return <div className="progress" id="prog"><i style={shown == null ? undefined : { '--p': `${shown}%` } as CSSProperties} /></div>;
}

export function Animals(): JSX.Element {
  st.useData((s) => s.rev);
  const s = st.state();
  const streak = st.currentStreak();
  const pending = st.pendingRewards();
  const toNext = 7 - (streak % 7);
  return (
    <section className="view">
      <TopBar title={t('animals.title')} />
      <div className="scroll">
        <div className="card">
          {pending ? <>
            <h2>{t('animals.waiting')}</h2><p>{t('animals.earned', { n: pending })}</p>
            <div className="btns"><button className="btn" onClick={openReward}>{t('animals.claim')}</button></div>
          </> : <>
            <h2>{t('animals.streak', { n: streak })}</h2>
            <p dangerouslySetInnerHTML={th('animals.howTo', { n: toNext, days: t('common.days', { n: toNext }) })} />
            <Progress pct={((streak % 7) / 7) * 100} />
          </>}
        </div>
        <div className="zoo">{ANIMALS.map((a) => {
          const un = s.animals.unlocked.includes(a.id);
          const active = s.animals.active === a.id;
          return (
            <button key={a.id} className={clsx(!un && 'locked', active && 'active')} onClick={() => (un ? chooseAnimal(a.id) : toast(t('animals.locked')))}>
              <AnimalView as="span" className="zoo-a" animal={a} frac={0.62} bubbles={false} />
              {active && <span className="badge">{t('animals.active')}</span>}
              {!un && <span className="lock"><LockIcon /></span>}<span className="nm">{un ? a.name : '???'}</span></button>
          );
        })}</div>
        <p className="foot-note">{t('animals.collected', { n: s.animals.unlocked.length, total: ANIMALS.length })}{s.animals.granted > ANIMALS.length - 1 ? t('animals.trophies', { n: s.animals.granted - ANIMALS.length + 1 }) : ''}</p>
      </div>
    </section>
  );
}
