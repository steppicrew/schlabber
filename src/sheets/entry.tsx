// Adding and editing entries, picking a drink, editing a drink.
import { Fragment, useRef, useState, type JSX } from 'react';
import clsx from 'clsx';
import { CATEGORIES, COLORS, MILK_OPTIONS, SHAPES, SHAPE_NAMES, alcoholPct, type MilkId, type Shape } from '../data.ts';
import * as st from '../store.ts';
import { dec, t } from '../i18n/index.ts';
import { fmt, ml, pctTxt, signed, th } from '../lib/format.ts';
import { StarIcon } from '../components/icons.tsx';
import { DrinkIcon } from '../components/common.tsx';
import { closeSheet, openSheet, toast } from '../ui.ts';
import { SheetHead, afterAdd, dateLabel } from './common.tsx';
import { openReward } from './reward.tsx';

/** HH:MM for <input type="time">, which takes only that form (a locale's "17.40" or "5:40 PM" leaves it empty). */
const timeOf = (ts: number): string => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/* ================================================================== add / edit entry */
interface AddProps { drink: st.Drink | FallbackDrink; day: string | null; entry: st.Entry | null }
/** An entry whose drink was deleted: shown with its saved name and a neutral glass. */
interface FallbackDrink { id: string; name: string; pct: number; ml: number; shape: 'glass'; color: string; milk?: undefined; note?: undefined }

export function openAdd(drinkId: string | null, { day = null, entry = null }: { day?: string | null; entry?: st.Entry | null } = {}): void {
  const d = st.drink(entry ? entry.d : drinkId)
    || (entry && { id: entry.d, name: entry.n, pct: entry.pct, ml: entry.ml, shape: 'glass' as const, color: '#B0BEC5' });
  if (!d) return;
  openSheet(<AddSheet drink={d} day={day} entry={entry} />);
}

function AddSheet({ drink: d, day, entry }: AddProps): JSX.Element {
  const td = st.today();
  const yesterday = st.addDays(td, -1);
  const [f, setF] = useState(() => {
    const last = entry ? null : st.lastChoice(d.id);   // a new entry starts from what was chosen last time
    return {
      ml: entry ? entry.ml : last?.ml ?? d.ml,
      opt: (entry ? entry.opt : d.milk ? last?.opt ?? 'kuh' : undefined) as MilkId | undefined,
      day: entry ? entry.day : day || td,
      time: entry ? timeOf(entry.t) : timeOf(Date.now()),
      pct: entry ? entry.pct : d.pct,
    };
  });
  // The amount the sheet opens with (remembered or the entry's) stays pickable as a chip.
  const [presets] = useState(() => {
    const p = d.shape === 'shot' ? [20, 40] : d.shape === 'espresso' ? [30, 60] : d.shape === 'flute' ? [100, 150, 200]
      : [100, 150, 200, 250, 300, 330, 400, 500, 750];
    return p.includes(f.ml) ? p : [...p, f.ml].sort((a, b) => a - b);
  });
  const [picking, setPicking] = useState(false);
  const [err, setErr] = useState('');
  const dayIn = useRef<HTMLInputElement>(null);
  const minDay = st.addDays(td, -366);
  const set = (patch: Partial<typeof f>): void => setF((x) => ({ ...x, ...patch }));

  const h = st.hyd(f.ml, f.pct);
  const isToday = f.day === td, isYest = f.day === yesterday;
  const otherDay = !isToday && !isYest;

  const pickDay = (): void => {
    setPicking(true);
    const i = dayIn.current;
    if (!i) return;
    i.hidden = false;   // visible right away, so the picker can open in this click
    try { i.showPicker(); } catch { i.focus(); }
  };

  const save = (): void => {
    const [hh = 0, mm = 0] = f.time.split(':').map(Number);
    const base = st.parseKey(f.day);
    const when = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (hh < st.state().settings.dayStart ? 1 : 0), hh, mm);
    if (when.getTime() > Date.now() + 60000) { setErr(t('add.future')); return; }
    if (entry) {
      st.updateEntry(entry.id, { ml: f.ml, opt: d.milk ? f.opt : undefined, day: f.day, t: when.getTime() });
      closeSheet();
      toast(t('common.saved'));
      return;
    }
    const before = st.totalOn(f.day);
    const pendingBefore = st.pendingRewards();
    const e = st.addEntry({ d: d.id, ml: f.ml, day: f.day, t: when.getTime(), opt: f.opt });
    closeSheet();
    afterAdd(e, before, pendingBefore, openReward);
  };

  const remove = (): void => {
    if (!entry) return;
    const removed = st.removeEntry(entry.id);
    closeSheet();
    if (removed) toast(t('add.deleted', { name: st.entryName(removed) }), { label: t('common.undo'), fn: () => st.restoreEntry(removed) });
  };

  // the star: a favourite stays in the drink bar on the home screen (also toggled in the drink list)
  const fav = st.useData((x) => x.data.drinks.quick.includes(d.id));
  const known = !!st.drink(d.id);

  return (
    <>
      <SheetHead icon={<DrinkIcon d={d} />} title={d.name} sub={`${t('common.hydration')} ${pctTxt(f.pct)}${d.note ? ` · ${d.note}` : ''}`}
        extra={known && <button className={clsx('star', fav && 'on')} onClick={() => st.toggleQuick(d.id)} aria-pressed={fav} aria-label={t(fav ? 'drinks.unstar' : 'drinks.star')}><StarIcon /></button>} />
      <div className="stepper"><button onClick={() => set({ ml: Math.min(3000, Math.max(10, f.ml - 50)) })} aria-label={t('add.less')}>−</button>
        <output id="mlout">{fmt(f.ml)}<small> ml</small></output>
        <button onClick={() => set({ ml: Math.min(3000, Math.max(10, f.ml + 50)) })} aria-label={t('add.more')}>+</button></div>
      <div className="chips">{presets.map((p) => <button key={p} className={clsx('chip', p === f.ml && 'on')} onClick={() => set({ ml: p })}>{p}</button>)}</div>
      {d.milk && <>
        <div className="opt-title">{t('add.milk')}</div>
        <div className="chips">{MILK_OPTIONS.map((o) => <button key={o.id} className={clsx('chip', f.opt === o.id && 'on')} onClick={() => set({ opt: o.id })}>{o.name}</button>)}</div>
      </>}
      <div className="opt-title">{t('add.when')}</div>
      <div className="chips"><button className={clsx('chip', isToday && 'on')} onClick={() => { set({ day: td }); setPicking(false); }}>{t('common.today')}</button>
        <button className={clsx('chip', isYest && 'on')} onClick={() => { set({ day: yesterday }); setPicking(false); }}>{t('common.yesterday')}</button>
        <button className={clsx('chip', otherDay && 'on')} onClick={pickDay}>{otherDay ? dateLabel(f.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : t('add.otherDay')}</button></div>
      <div className="when"><input className="input" type="date" ref={dayIn} value={f.day} min={minDay} max={td} hidden={!otherDay && !picking} aria-label={t('add.date')}
        onChange={(e) => { const v = e.target.value; if (st.isKey(v) && v <= td && v >= minDay) set({ day: v }); }} />
        <input className="input" type="time" value={f.time} aria-label={t('add.time')}
          onChange={(e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) set({ time: e.target.value }); }} /></div>
      <p className={clsx('preview', h < 0 && 'neg')}>= <b>{signed(h)}</b> {t('common.hydration')}{h < 0 ? ` · ${t('add.alcohol')}` : ''}</p>
      <p className="preview" hidden={!err}>{err}</p>
      <button className="btn" onClick={save}>{entry ? t('common.save') : f.day === td ? t('add.add') : t('add.later')}</button>
      {entry && <button className="btn danger" onClick={remove}>{t('add.delete')}</button>}
    </>
  );
}

/* ================================================================== catalog */
export function openCatalog(day: string | null = null): void {
  openSheet(<CatalogSheet day={day} />);
}

function CatalogSheet({ day }: { day: string | null }): JSX.Element {
  const [q, setQ] = useState('');
  const [recent] = useState(() => st.recentDrinks(6));
  const query = q.trim().toLowerCase();
  const list = st.allDrinks().filter((d) => !query || d.name.toLowerCase().includes(query));
  const row = (d: st.Drink, key: string): JSX.Element => (
    <button key={key} className="row" onClick={() => openAdd(d.id, { day })}><DrinkIcon d={d} />
      <span className="grow"><span className="t">{d.name}</span><span className="s">{fmt(st.lastChoice(d.id)?.ml ?? d.ml)} ml</span></span>
      <span className={clsx('pct', d.pct < 0 && 'neg')}>{pctTxt(d.pct)}</span></button>
  );
  return (
    <>
      <SheetHead title={day && day !== st.today() ? t('catalog.later', { day: dateLabel(day) }) : t('catalog.pick')} />
      <input className="input search" type="search" placeholder={t('catalog.search')} value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} />
      <div id="cat-list">
        {!query && recent.length > 0 && <><div className="cat-title">{t('catalog.recent')}</div>{recent.map((d) => row(d, 'r-' + d.id))}</>}
        {CATEGORIES.map((c) => {
          const ds = list.filter((d) => d.cat === c.id);
          return ds.length ? <Fragment key={c.id}><div className="cat-title">{c.name}</div>{ds.map((d) => row(d, d.id))}</Fragment> : null;
        })}
        {list.length ? null : <p className="empty-note">{t('catalog.none')}</p>}
      </div>
      <button className="btn soft" onClick={() => openDrinkEdit(null)}>{t('catalog.new')}</button>
    </>
  );
}

/* ================================================================== drink editor */
export function openDrinkEdit(id: string | null): void {
  openSheet(<DrinkEditSheet d={id ? st.drink(id) : null} />);
}

function DrinkEditSheet({ d }: { d: st.Drink | null }): JSX.Element {
  const custom = !d || !!d.custom;
  const [f, setF] = useState(() => {
    const init = d
      ? { name: d.name, cat: d.cat, shape: d.shape as Shape, color: d.color, pct: d.pct, ml: d.ml, alc: d.abv != null && d.abv > 0, abv: d.abv ?? 5 }
      : { name: '', cat: 'andere', shape: 'glass' as Shape, color: COLORS[0]!, pct: 100, ml: 250, alc: false, abv: 5 };
    return init;
  });
  const set = (patch: Partial<typeof f>): void => setF((x) => ({ ...x, ...patch }));
  const pct = f.alc && custom ? alcoholPct(f.abv || 0) : f.pct;
  const icon = { shape: f.shape, color: f.color, x: d?.x };

  const save = (): void => {
    try {
      if (custom) st.saveCustom({ id: d?.id, name: f.name, cat: f.cat, shape: f.shape, color: f.color, pct, ml: f.ml, abv: f.alc ? f.abv : undefined });
      else if (d) st.editBuiltin(d.id, { pct, ml: f.ml });
    } catch (err) { toast(err instanceof Error ? err.message : String(err)); return; }
    closeSheet(); toast(t('common.saved'));
  };

  return (
    <>
      <SheetHead icon={<DrinkIcon d={icon} />} title={d ? d.name : t('drinkEdit.own')} sub={custom ? t('drinkEdit.own') : t('drinkEdit.water', { n: d?.water })} />
      {custom && <>
        <label className="field"><span>{t('drinkEdit.name')}</span><input className="input" maxLength={30} value={f.name} placeholder={t('drinkEdit.namePh')} autoComplete="off" onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field"><span>{t('drinkEdit.cat')}</span><select className="input" value={f.cat} onChange={(e) => set({ cat: e.target.value })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="field"><span>{t('drinkEdit.shape')}</span><div className="shapes">{SHAPES.map((sh) => (
          <button key={sh} className={clsx(sh === f.shape && 'on')} onClick={() => set({ shape: sh })} aria-label={SHAPE_NAMES[sh]}><DrinkIcon d={{ shape: sh, color: f.color }} /></button>))}</div></div>
        <div className="field"><span>{t('drinkEdit.color')}</span><div className="swatches">{COLORS.map((c) => (
          <button key={c} className={clsx(c === f.color && 'on')} onClick={() => set({ color: c })} aria-label={t('drinkEdit.colorAria', { c })}><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill={c} /></svg></button>))}</div></div>
        <label className="set-row"><span className="grow"><span className="t">{t('drinkEdit.alc')}</span><span className="s">{t('drinkEdit.alcSub')}</span></span>
          <input type="checkbox" className="toggle" checked={f.alc} onChange={(e) => set(e.target.checked ? { alc: true } : { alc: false, pct: 100 })} /></label>
      </>}
      {f.alc && custom && <>
        <div className="opt-title">{t('drinkEdit.abv')}</div>
        <div className="stepper"><button onClick={() => set({ abv: Math.min(80, Math.max(0.5, Math.round((f.abv - 0.5) * 2) / 2)) })}>−</button><output>{dec(f.abv)}<small> %</small></output>
          <button onClick={() => set({ abv: Math.min(80, Math.max(0.5, Math.round((f.abv + 0.5) * 2) / 2)) })}>+</button></div>
      </>}
      <div className="opt-title">{t('common.hydration')}</div>
      <div className="stepper"><button onClick={() => set({ pct: Math.min(200, Math.max(-400, pct - 5)) })} disabled={f.alc && custom}>−</button>
        <output className={clsx(pct < 0 && 'neg')}>{pctTxt(pct)}</output>
        <button onClick={() => set({ pct: Math.min(200, Math.max(-400, pct + 5)) })} disabled={f.alc && custom}>+</button></div>
      <p className="preview" dangerouslySetInnerHTML={pct < 0
        ? th('drinkEdit.neg', { ml: fmt(f.ml), x: ml(Math.abs(st.hyd(f.ml, pct))) })
        : th('drinkEdit.pos', { ml: fmt(f.ml), x: ml(st.hyd(f.ml, pct)) })} />
      {d?.builtin && <p className="small-note">{t('drinkEdit.source', { src: d.src })}{d.abv ? t('drinkEdit.alcSource') : ''}</p>}
      <div className="opt-title">{t('drinkEdit.defaultMl')}</div>
      <div className="stepper"><button onClick={() => set({ ml: Math.min(2000, Math.max(10, f.ml - 10)) })}>−</button><output>{fmt(f.ml)}<small> ml</small></output>
        <button onClick={() => set({ ml: Math.min(2000, Math.max(10, f.ml + 10)) })}>+</button></div>
      <button className="btn" onClick={save}>{t('common.save')}</button>
      {d?.custom && <button className="btn danger" onClick={() => { st.deleteCustom(d.id); closeSheet(); toast(t('add.deleted', { name: d.name })); }}>{t('drinkEdit.delete')}</button>}
      {d?.builtin && d.edited && <button className="btn danger" onClick={() => { st.resetBuiltin(d.id); closeSheet(); toast(t('drinkEdit.resetDone')); }}>{t('drinkEdit.reset')}</button>}
    </>
  );
}
