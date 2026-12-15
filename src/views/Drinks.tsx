import { Fragment, type JSX } from 'react';
import clsx from 'clsx';
import { CATEGORIES } from '../data.ts';
import * as st from '../store.ts';
import { dec, t } from '../i18n/index.ts';
import { fmt, pctTxt } from '../lib/format.ts';
import { DrinkIcon, TopBar } from '../components/common.tsx';
import { StarIcon } from '../components/icons.tsx';
import { openDrinkEdit } from '../sheets/index.ts';

export function Drinks(): JSX.Element {
  st.useData((s) => s.rev);
  const q = st.quickDrinks();
  const all = st.allDrinks();
  const quick = new Set(st.state().drinks.quick);
  return (
    <section className="view">
      <TopBar title={t('drinks.title')} back="settings" right={<button className="icon-btn" onClick={() => openDrinkEdit(null)} aria-label={t('drinks.newAria')}>＋</button>} />
      <div className="scroll">
        <p className="lead">{t('drinks.lead')}</p>
        <div className="sec-title">{t('drinks.quick')}</div>
        <div className="card">{q.length ? q.map((d, i) => (
          <div key={d.id} className="row"><DrinkIcon d={d} /><span className="grow"><span className="t">{d.name}</span></span>
            <span className="move"><button onClick={() => st.moveQuick(d.id, -1)} disabled={i === 0} aria-label={t('drinks.up')}>▲</button>
              <button onClick={() => st.moveQuick(d.id, 1)} disabled={i === q.length - 1} aria-label={t('drinks.down')}>▼</button></span>
            <button className="star on" onClick={() => st.toggleQuick(d.id)} aria-label={t('drinks.unstar')}><StarIcon /></button></div>
        )) : <p className="empty-note">{t('drinks.emptyQuick')}</p>}</div>
        {CATEGORIES.map((c) => {
          const ds = all.filter((d) => d.cat === c.id);
          return ds.length ? (
            <Fragment key={c.id}>
              <div className="sec-title">{c.name}</div>
              <div className="card">{ds.map((d) => (
                <div key={d.id} className="row">
                  <button className="row-btn" onClick={() => openDrinkEdit(d.id)}><DrinkIcon d={d} /><span className="grow"><span className="t">{d.name}</span>
                    <span className="s">{d.custom ? t('drinks.own') : d.edited ? t('drinks.edited') : ''}{fmt(d.ml)} ml{d.abv ? t('drinks.abv', { abv: dec(d.abv) }) : ''}</span></span>
                    <span className={clsx('pct', d.pct < 0 && 'neg')}>{pctTxt(d.pct)}</span></button>
                  <button className={clsx('star', quick.has(d.id) && 'on')} onClick={() => st.toggleQuick(d.id)} aria-label={t('drinks.star')}><StarIcon /></button></div>
              ))}</div>
            </Fragment>
          ) : null;
        })}
      </div>
    </section>
  );
}
