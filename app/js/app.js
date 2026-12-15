// Schlabber – main UI. All user text goes through html`` (escaped); raw() only wraps our own SVG.
import { ANIMALS, CATEGORIES, COLORS, MILK_OPTIONS, SHAPES, SHAPE_NAMES, alcoholPct, animalById, animalSVG, drinkIcon, levelY } from './data.js';
import * as st from './store.js';
import * as push from './push.js';
import { isNative } from './native.js';
import { CONFIG } from './config.js';
import * as adx from './adx.js';
import { $, $$, ICON, blub, celebrate, closeSheet, confetti, countTo, esc, fmt, html, isRaw, liters, ml, openSheet, pctTxt, raw, setHTML, sheetBody, signed, toast } from './ui.js';
// The translator is tt here: many functions below already use t for today's date key.
import { LANGS, date as fmtDate, dec, t as tt, time as fmtTime } from './i18n.js';

/** A catalogue text that holds trusted markup (<b>); every var is escaped unless it is raw() already. */
const th = (key, vars = {}) => raw(tt(key, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, isRaw(v) ? v.s : esc(v)]))));

const app = $('#app');
let view = 'home';
let uid = 0;
const nextUid = () => ++uid;

/* ================================================================== routing */
function show(v, opts = {}) {
  const keepScroll = opts.keep && v === view ? $('.scroll')?.scrollTop : 0;
  view = v;
  closeSheet(true);
  ({ home: renderHome, history: renderHistory, drinks: renderDrinks, animals: renderAnimals, settings: renderSettings, onboard: renderOnboard })[v](opts);
  const sc = $('.scroll');
  if (sc) sc.scrollTop = keepScroll || 0;
}
const rerender = () => show(view, { keep: true });

/* ================================================================== helpers */
const S = () => st.state();
const animal = () => animalById(S().animals.active);
const dateLabel = (k, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  const t = st.today();
  if (k === t) return tt('common.today');
  if (k === st.addDays(t, -1)) return tt('common.yesterday');
  return fmtDate(st.parseKey(k), opts);
};
const timeOf = (ts) => fmtTime(new Date(ts));
const icon = (d) => raw(drinkIcon(d || { shape: 'glass', color: '#B0BEC5' }));
const topBar = (title, back = 'home', right = '') => html`<header class="top">
  <button class="icon-btn" data-act="go" data-v="${back}" aria-label="${tt('common.back')}">${raw(ICON.back)}</button>
  <h1>${title}</h1>${right || raw('<span class="spacer"></span>')}</header>`;

function setLevel(svg, frac, animate = true) {
  const g = svg && $('.water', svg);
  if (!g) return;
  const a = { top: +g.dataset.top, bottom: +g.dataset.bottom };
  const tf = `translate(0px, ${levelY(a, frac).toFixed(1)}px)`;
  if (!animate) {
    g.style.transition = 'none';
    g.style.transform = tf;
    g.getBoundingClientRect();
    g.style.transition = '';
  } else g.style.transform = tf;
}
function mountAnimal(el, a, frac, opts = {}) {
  setHTML(el, raw(animalSVG(a, frac, nextUid(), opts)));
  const svg = $('svg', el);
  setLevel(svg, frac, false);
  return svg;
}

/* ================================================================== home */
let homeShown = { total: null, animal: null, happy: null };

function renderHome() {
  const s = S();
  setHTML(app, html`<section class="view" id="home">
    <header class="top">
      <button class="streak" data-act="go" data-v="animals" id="streak"></button>
      <div class="top-r">
        <button class="icon-btn" data-act="go" data-v="history" aria-label="${tt('home.history')}">${raw(ICON.cal)}</button>
        <button class="icon-btn" data-act="go" data-v="settings" aria-label="${tt('home.settings')}">${raw(ICON.gear)}</button>
      </div>
    </header>
    <div class="hero">
      <div class="amount" id="amt"></div>
      <div class="sub" id="sub"></div>
    </div>
    <div class="stage" id="stage"></div>
    <div id="banners"></div>
    <nav class="quick" id="quick" aria-label="${tt('home.drinks')}"></nav>
  </section>`);
  homeShown = { total: null, animal: null, happy: null };
  updateHome(false);
  if (!s.profile) show('onboard');
}

function updateHome(animate = true) {
  if (view !== 'home' || !$('#home')) return;
  const s = S();
  const t = st.today();
  const total = st.totalOn(t);
  const goal = st.goalOn(t);
  const frac = Math.max(0, total / goal);
  const happy = total >= goal;
  const a = animal();

  // amount
  const amt = $('#amt');
  const render = (v) => fmt(v);
  amt.classList.toggle('neg', total < 0);
  if (homeShown.total == null || !animate) setHTML(amt, html`<span id="amtn">${render(total)}</span><small>ml</small>`);
  else countTo($('#amtn'), homeShown.total, total, render);
  setHTML($('#sub'), html`${tt('common.hydration')} · <b>${Math.max(0, Math.round(frac * 100))} %</b> ${tt('common.of')} ${liters(goal)}`);

  // animal
  const stage = $('#stage');
  if (homeShown.animal !== a.id) {
    mountAnimal(stage, a, frac, { happy });
    homeShown.happy = happy;
  } else {
    const svg = $('svg', stage);
    if (homeShown.happy !== happy) { setHTML($('.face', svg), raw(a.face(happy))); homeShown.happy = happy; }
    setLevel(svg, frac, animate);
  }
  homeShown.animal = a.id;
  homeShown.total = total;

  // streak
  const n = st.currentStreak();
  const sb = $('#streak');
  sb.classList.toggle('zero', n === 0);
  sb.setAttribute('aria-label', tt('home.streakAria', { n }));
  setHTML(sb, html`<span class="paw">${raw(ICON.paw)}</span><b>${n}</b><span>${tt('common.days', { n })}</span>`);

  // banners
  const b = [];
  const pending = st.pendingRewards();
  if (pending > 0) {
    b.push(html`<button class="banner reward" data-act="reward"><span class="b-ico">🎁</span><span>${tt('home.rewards', { n: pending })}</span><span>›</span></button>`);
  }
  const y = st.addDays(t, -1);
  const hour = new Date().getHours();
  if (!pending && hour < 11 && s.entries.length && !st.reached(y) && (st.totalOn(y) > 0 || st.reached(st.addDays(y, -1))) && s.settings.dismissed.nachtrag !== t) {
    b.push(html`<div class="banner"><span class="b-ico">🕙</span><span>${tt('home.forgot')} <button class="link" data-act="catalog" data-day="${y}">${tt('home.addLater')}</button></span><button class="x" data-act="dismiss" data-k="nachtrag" aria-label="${tt('common.hide')}">✕</button></div>`);
  }
  const month = t.slice(0, 7);
  if (!pending && s.entries.length >= 20 && Date.now() - s.settings.lastBackup > 30 * 864e5 && s.settings.dismissed.backup !== month) {
    b.push(html`<div class="banner"><span class="b-ico">💾</span><span>${tt('home.backupDue')} <button class="link" data-act="backup-file">${tt('home.backupNow')}</button></span><button class="x" data-act="dismiss" data-k="backup" data-val="${month}" aria-label="${tt('common.hide')}">✕</button></div>`);
  }
  if (st.saveProblem()) b.push(html`<div class="banner"><span class="b-ico">⚠️</span><span>${tt('home.saveProblem')}</span></div>`);
  setHTML($('#banners'), html`${b}`);

  // quick bar: the chosen drinks, then up to three recently drunk ones that aren't among them
  const q = st.quickDrinks();
  const recent = st.recentDrinks(10).filter((d) => !q.some((x) => x.id === d.id)).slice(0, 3);
  const tile = (d, cls = '') => html`<button class="qd ${cls}" data-act="add" data-id="${d.id}" ${cls ? html`aria-label="${tt('home.recent', { name: d.name })}"` : ''}>
      <span class="ic">${icon(d)}<span class="plus">+</span></span><span class="nm">${d.name}</span><span class="ml">${fmt(st.lastChoice(d.id)?.ml ?? d.ml)} ml</span></button>`;
  setHTML($('#quick'), html`${q.map((d) => tile(d))}${recent.map((d) => tile(d, 'recent'))}
    <button class="qd more" data-act="catalog"><span class="ic"><span class="circle">＋</span></span><span class="nm">${tt('home.allDrinks')}</span></button>`);
}

function dropAnimation() {
  const stage = $('#stage');
  if (!stage || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const svg = $('svg', stage);
  const d = document.createElement('div');
  d.className = 'drop';
  setHTML(d, raw(ICON.drop));
  const r = svg.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  d.style.setProperty('--fall', Math.max(60, r.top - sr.top + r.height * 0.6) + 'px');
  stage.appendChild(d);
  setTimeout(() => d.remove(), 700);
  setTimeout(() => { svg.classList.remove('bounce'); svg.getBoundingClientRect(); svg.classList.add('bounce'); }, 450);
}

/* ================================================================== add / edit entry */
function openAdd(drinkId, { day = null, entry = null } = {}) {
  const d = st.drink(entry ? entry.d : drinkId) || (entry && { id: entry.d, name: entry.n, pct: entry.pct, ml: entry.ml, shape: 'glass', color: '#B0BEC5' });
  if (!d) return;
  const t = st.today();
  const now = new Date();
  const last = entry ? null : st.lastChoice(d.id);   // a new entry starts from what was chosen last time
  const f = {
    ml: entry ? entry.ml : last?.ml ?? d.ml,
    opt: entry ? entry.opt : d.milk ? last?.opt ?? 'kuh' : undefined,
    day: entry ? entry.day : day || t,
    time: entry ? timeOf(entry.t) : timeOf(now),
    pct: entry ? entry.pct : d.pct,
  };
  const presets = d.shape === 'shot' ? [20, 40] : d.shape === 'espresso' ? [30, 60] : d.shape === 'flute' ? [100, 150, 200] :
    [100, 150, 200, 250, 300, 330, 400, 500, 750];
  // The amount the sheet opens with (remembered or the entry's) stays pickable as a chip.
  const preset = presets.includes(f.ml) ? presets : [...presets, f.ml].sort((a, b) => a - b);
  const minDay = st.addDays(t, -366);

  const draw = () => {
    const h = st.hyd(f.ml, f.pct);
    const isToday = f.day === t, isYest = f.day === st.addDays(t, -1);
    setHTML(sheetBody(), html`
      <div class="sheet-head">${icon(d)}<div class="grow"><h2>${d.name}</h2><p>${tt('common.hydration')} ${pctTxt(f.pct)}${d.note ? ` · ${d.note}` : ''}</p></div>
        <button class="close" data-act="sheet-close" aria-label="${tt('common.close')}">✕</button></div>
      <div class="stepper"><button data-act="ml-step" data-n="-50" aria-label="${tt('add.less')}">−</button>
        <output id="mlout">${fmt(f.ml)}<small> ml</small></output>
        <button data-act="ml-step" data-n="50" aria-label="${tt('add.more')}">+</button></div>
      <div class="chips">${preset.map((p) => html`<button class="chip ${p === f.ml ? 'on' : ''}" data-act="ml-set" data-n="${p}">${p}</button>`)}</div>
      ${d.milk ? html`<div class="opt-title">${tt('add.milk')}</div><div class="chips">${MILK_OPTIONS.map((o) => html`<button class="chip ${f.opt === o.id ? 'on' : ''}" data-act="opt" data-o="${o.id}">${o.name}</button>`)}</div>` : ''}
      <div class="opt-title">${tt('add.when')}</div>
      <div class="chips"><button class="chip ${isToday ? 'on' : ''}" data-act="day" data-d="${t}">${tt('common.today')}</button>
        <button class="chip ${isYest ? 'on' : ''}" data-act="day" data-d="${st.addDays(t, -1)}">${tt('common.yesterday')}</button>
        <button class="chip ${!isToday && !isYest ? 'on' : ''}" data-act="day-pick">${!isToday && !isYest ? dateLabel(f.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : tt('add.otherDay')}</button></div>
      <div class="when"><input class="input" type="date" id="f-day" value="${f.day}" min="${minDay}" max="${t}" ${!isToday && !isYest ? '' : 'hidden'} aria-label="${tt('add.date')}">
        <input class="input" type="time" id="f-time" value="${f.time}" aria-label="${tt('add.time')}"></div>
      <p class="preview ${h < 0 ? 'neg' : ''}">= <b>${signed(h)}</b> ${tt('common.hydration')}${h < 0 ? ` · ${tt('add.alcohol')}` : ''}</p>
      <p class="preview" id="f-err" hidden></p>
      <button class="btn" data-act="add-save">${entry ? tt('common.save') : f.day === t ? tt('add.add') : tt('add.later')}</button>
      ${entry ? html`<button class="btn danger" data-act="entry-del">${tt('add.delete')}</button>` : ''}`);
    const dayIn = $('#f-day'), timeIn = $('#f-time');
    dayIn.onchange = () => { if (st.isKey(dayIn.value) && dayIn.value <= t && dayIn.value >= minDay) { f.day = dayIn.value; draw(); } };
    timeIn.onchange = () => { if (/^\d{2}:\d{2}$/.test(timeIn.value)) f.time = timeIn.value; };
  };

  openSheet('');
  draw();
  sheetActions = {
    'ml-step': (el) => { f.ml = Math.min(3000, Math.max(10, f.ml + +el.dataset.n)); draw(); },
    'ml-set': (el) => { f.ml = +el.dataset.n; draw(); },
    opt: (el) => { f.opt = el.dataset.o; draw(); },
    day: (el) => { f.day = el.dataset.d; draw(); },
    'day-pick': () => { const i = $('#f-day'); i.hidden = false; try { i.showPicker(); } catch { i.focus(); } },
    'entry-del': () => {
      const removed = st.removeEntry(entry.id);
      closeSheet();
      afterChange();
      if (removed) toast(tt('add.deleted', { name: st.entryName(removed) }), { label: tt('common.undo'), fn: () => { st.restoreEntry(removed); afterChange(); } });
    },
    'add-save': () => {
      const [hh, mm] = f.time.split(':').map(Number);
      const base = st.parseKey(f.day);
      const when = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (hh < S().settings.dayStart ? 1 : 0), hh, mm);
      if (when.getTime() > Date.now() + 60000) {
        const e = $('#f-err'); e.hidden = false; e.textContent = tt('add.future'); return;
      }
      if (entry) {
        st.updateEntry(entry.id, { ml: f.ml, opt: d.milk ? f.opt : undefined, day: f.day, t: when.getTime() });
        closeSheet();
        afterChange();
        toast('Gespeichert');
        return;
      }
      const before = st.totalOn(f.day);
      const pendingBefore = st.pendingRewards();
      const e = st.addEntry({ d: d.id, ml: f.ml, day: f.day, t: when.getTime(), opt: f.opt });
      closeSheet();
      afterAdd(e, before, pendingBefore);
    },
  };
}

function afterChange() {
  if (view === 'home') updateHome(true);
  else rerender();
}

function afterAdd(e, before, pendingBefore) {
  const goal = st.goalOn(e.day);
  const after = st.totalOn(e.day);
  const h = st.hyd(e.ml, e.pct);
  const isToday = e.day === st.today();
  const undo = { label: tt('common.undo'), fn: () => { st.removeEntry(e.id); afterChange(); } };
  if (view === 'home' && isToday) {
    dropAnimation();
    setTimeout(() => updateHome(true), 350);
  } else afterChange();
  blub(S().settings.sound && h > 0);
  toast(`${signed(h)} · ${st.entryName(e)}${isToday ? '' : ` · ${tt('add.addedLater', { day: dateLabel(e.day) })}`}`, undo);
  const crossed = before < goal && after >= goal;
  if (crossed) {
    setTimeout(() => {
      confetti();
      blub(S().settings.sound, true);
      celebrate(isToday ? tt('add.goalToday') : tt('add.goalDay', { day: dateLabel(e.day) }));
    }, 900);
  }
  if (st.pendingRewards() > pendingBefore) setTimeout(openReward, crossed ? 3000 : 1200);
}

/* ================================================================== catalog */
function openCatalog({ day = null } = {}) {
  let q = '';
  const recent = st.recentDrinks(6);
  const row = (d) => html`<button class="row" data-act="cat-pick" data-id="${d.id}">${icon(d)}
          <span class="grow"><span class="t">${d.name}</span><span class="s">${fmt(st.lastChoice(d.id)?.ml ?? d.ml)} ml</span></span>
          <span class="pct ${d.pct < 0 ? 'neg' : ''}">${pctTxt(d.pct)}</span></button>`;
  const draw = () => {
    const list = st.allDrinks().filter((d) => !q || d.name.toLowerCase().includes(q));
    setHTML(sheetBody(), html`
      <div class="sheet-head"><div class="grow"><h2>${day && day !== st.today() ? tt('catalog.later', { day: dateLabel(day) }) : tt('catalog.pick')}</h2></div>
        <button class="close" data-act="sheet-close" aria-label="${tt('common.close')}">✕</button></div>
      <input class="input search" type="search" id="cat-q" placeholder="${tt('catalog.search')}" value="${q}" autocomplete="off">
      <div id="cat-list">${!q && recent.length ? html`<div class="cat-title">${tt('catalog.recent')}</div>${recent.map((d) => row(d))}` : ''}${CATEGORIES.map((c) => {
        const ds = list.filter((d) => d.cat === c.id);
        return ds.length ? html`<div class="cat-title">${c.name}</div>${ds.map((d) => row(d))}` : '';
      })}${list.length ? '' : html`<p class="empty-note">${tt('catalog.none')}</p>`}</div>
      <button class="btn soft" data-act="drink-new">${tt('catalog.new')}</button>`);
    const inp = $('#cat-q');
    inp.oninput = () => { q = inp.value.trim().toLowerCase(); const pos = inp.selectionStart; draw(); const n = $('#cat-q'); n.focus(); n.setSelectionRange(pos, pos); };
  };
  openSheet('');
  draw();
  sheetActions = {
    'cat-pick': (el) => openAdd(el.dataset.id, { day }),
    'drink-new': () => openDrinkEdit(null),
  };
}

/* ================================================================== drink editor */
function openDrinkEdit(id) {
  const d = id ? st.drink(id) : null;
  const custom = !d || d.custom;
  const f = d ? { ...d, alc: d.abv != null && d.abv > 0 } : { name: '', cat: 'andere', shape: 'glass', color: COLORS[0], pct: 100, ml: 250, alc: false, abv: 5 };
  if (f.alc && f.abv == null) f.abv = 5;
  const draw = () => {
    if (f.alc && custom) f.pct = alcoholPct(f.abv || 0);
    setHTML(sheetBody(), html`
      <div class="sheet-head">${icon(f)}<div class="grow"><h2>${d ? d.name : tt('drinkEdit.own')}</h2><p>${custom ? tt('drinkEdit.own') : tt('drinkEdit.water', { n: d.water })}</p></div>
        <button class="close" data-act="sheet-close" aria-label="${tt('common.close')}">✕</button></div>
      ${custom ? html`<label class="field"><span>${tt('drinkEdit.name')}</span><input class="input" id="de-name" maxlength="30" value="${f.name}" placeholder="${tt('drinkEdit.namePh')}" autocomplete="off"></label>
        <label class="field"><span>${tt('drinkEdit.cat')}</span><select class="input" id="de-cat">${CATEGORIES.map((c) => html`<option value="${c.id}" ${c.id === f.cat ? 'selected' : ''}>${c.name}</option>`)}</select></label>
        <div class="field"><span>${tt('drinkEdit.shape')}</span><div class="shapes">${SHAPES.map((sh) => html`<button class="${sh === f.shape ? 'on' : ''}" data-act="de-shape" data-s="${sh}" aria-label="${SHAPE_NAMES[sh]}">${icon({ shape: sh, color: f.color })}</button>`)}</div></div>
        <div class="field"><span>${tt('drinkEdit.color')}</span><div class="swatches">${COLORS.map((c) => html`<button class="${c === f.color ? 'on' : ''}" data-act="de-color" data-c="${c}" aria-label="${tt('drinkEdit.colorAria', { c })}">${raw(`<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="${c}"/></svg>`)}</button>`)}</div></div>
        <label class="set-row"><span class="grow"><span class="t">${tt('drinkEdit.alc')}</span><span class="s">${tt('drinkEdit.alcSub')}</span></span><input type="checkbox" class="toggle" id="de-alc" ${f.alc ? 'checked' : ''}></label>` : ''}
      ${f.alc && custom ? html`<div class="opt-title">${tt('drinkEdit.abv')}</div>
        <div class="stepper"><button data-act="de-abv" data-n="-0.5">−</button><output>${dec(f.abv)}<small> %</small></output><button data-act="de-abv" data-n="0.5">+</button></div>` : ''}
      <div class="opt-title">${tt('common.hydration')}</div>
      <div class="stepper"><button data-act="de-pct" data-n="-5" ${f.alc && custom ? 'disabled' : ''}>−</button><output class="${f.pct < 0 ? 'neg' : ''}">${pctTxt(f.pct)}</output><button data-act="de-pct" data-n="5" ${f.alc && custom ? 'disabled' : ''}>+</button></div>
      <p class="preview">${f.pct < 0 ? th('drinkEdit.neg', { ml: fmt(f.ml), x: ml(Math.abs(st.hyd(f.ml, f.pct))) }) : th('drinkEdit.pos', { ml: fmt(f.ml), x: ml(st.hyd(f.ml, f.pct)) })}</p>
      ${d && d.builtin ? html`<p class="small-note">${tt('drinkEdit.source', { src: d.src })}${d.abv ? tt('drinkEdit.alcSource') : ''}</p>` : ''}
      <div class="opt-title">${tt('drinkEdit.defaultMl')}</div>
      <div class="stepper"><button data-act="de-ml" data-n="-10">−</button><output>${fmt(f.ml)}<small> ml</small></output><button data-act="de-ml" data-n="10">+</button></div>
      <button class="btn" data-act="de-save">${tt('common.save')}</button>
      ${d && d.custom ? html`<button class="btn danger" data-act="de-del">${tt('drinkEdit.delete')}</button>` : ''}
      ${d && d.builtin && d.edited ? html`<button class="btn danger" data-act="de-reset">${tt('drinkEdit.reset')}</button>` : ''}`);
    const nm = $('#de-name'); if (nm) nm.oninput = () => { f.name = nm.value; };
    const cat = $('#de-cat'); if (cat) cat.onchange = () => { f.cat = cat.value; };
    const alc = $('#de-alc'); if (alc) alc.onchange = () => { f.alc = alc.checked; if (!f.alc) f.pct = 100; draw(); };
  };
  openSheet('');
  draw();
  sheetActions = {
    'de-shape': (el) => { f.shape = el.dataset.s; draw(); },
    'de-color': (el) => { f.color = el.dataset.c; draw(); },
    'de-abv': (el) => { f.abv = Math.min(80, Math.max(0.5, Math.round((f.abv + +el.dataset.n) * 2) / 2)); draw(); },
    'de-pct': (el) => { f.pct = Math.min(200, Math.max(-400, f.pct + +el.dataset.n)); draw(); },
    'de-ml': (el) => { f.ml = Math.min(2000, Math.max(10, f.ml + +el.dataset.n)); draw(); },
    'de-save': () => {
      try {
        if (custom) st.saveCustom({ id: d?.id, name: f.name, cat: f.cat, shape: f.shape, color: f.color, pct: f.pct, ml: f.ml, abv: f.alc ? f.abv : undefined });
        else st.editBuiltin(d.id, { pct: f.pct, ml: f.ml });
      } catch (err) { toast(err.message); return; }
      closeSheet(); rerender(); toast(tt('common.saved'));
    },
    'de-del': () => { st.deleteCustom(d.id); closeSheet(); rerender(); toast(tt('add.deleted', { name: d.name })); },
    'de-reset': () => { st.resetBuiltin(d.id); closeSheet(); rerender(); toast(tt('drinkEdit.resetDone')); },
  };
}

/* ================================================================== history */
const H = { month: null, sel: null, mode: 'tage', off: 0 };
const WD = () => tt('history.wd').split(',');   // Monday first

function renderHistory(opts = {}) {
  const t = st.today();
  if (!opts.keep || !H.sel) { H.sel = t; H.month = t.slice(0, 7) + '-01'; H.off = 0; }
  const first = H.month;
  const daysInMonth = new Date(+first.slice(0, 4), +first.slice(5, 7), 0).getDate();
  const lead = st.weekday(first);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(html`<span></span>`);
  for (let i = 0; i < daysInMonth; i++) {
    const k = st.addDays(first, i);
    const fut = k > t;
    const hit = !fut && st.reached(k);
    const tot = st.totalOn(k);
    const p = fut ? 0 : Math.max(0, Math.min(100, Math.round((tot / st.goalOn(k)) * 100)));
    const wd = st.weekday(k);
    const jl = hit && wd > 0 && i > 0 && st.reached(st.addDays(k, -1));
    const jr = hit && wd < 6 && i < daysInMonth - 1 && st.addDays(k, 1) <= t && st.reached(st.addDays(k, 1));
    const cls = ['d', fut && 'future', hit && 'hit', !hit && p > 0 && 'some', jl && 'jl', jr && 'jr', k === t && 'today', k === H.sel && 'sel'].filter(Boolean).join(' ');
    cells.push(html`<button class="${cls}" data-act="h-sel" data-d="${k}" ${fut ? 'disabled' : ''} aria-label="${dateLabel(k)}: ${p} %">
      ${!hit && p > 0 && k !== H.sel ? raw(`<svg class="ring" viewBox="0 0 38 38"><circle cx="19" cy="19" r="17" pathLength="100" stroke-dasharray="${p} 100"/></svg>`) : ''}
      <span class="n">${i + 1}</span></button>`);
  }
  const monthName = fmtDate(st.parseKey(first), { month: 'long', year: 'numeric' });
  const prevMonth = (() => { const d = st.parseKey(first); d.setMonth(d.getMonth() - 1); return st.keyOf(d); })();
  const nextMonth = (() => { const d = st.parseKey(first); d.setMonth(d.getMonth() + 1); return st.keyOf(d); })();

  const sel = H.sel;
  const selTotal = st.totalOn(sel), selGoal = st.goalOn(sel);
  const entries = st.entriesOn(sel);
  const hist = st.history();
  const streak = st.currentStreak();

  setHTML(app, html`<section class="view">
    ${topBar(tt('history.title'))}
    <div class="scroll">
      <div class="card">
        <div class="cal-head"><button class="nav-btn" data-act="h-month" data-m="${prevMonth}" aria-label="${tt('history.prevMonth')}">‹</button>
          <h2>${monthName}</h2><button class="nav-btn" data-act="h-month" data-m="${nextMonth}" ${nextMonth > t ? 'disabled' : ''} aria-label="${tt('history.nextMonth')}">›</button></div>
        <div class="cal">${WD().map((w) => html`<span class="wd">${w}</span>`)}${cells}</div>
      </div>
      <div class="card">
        <h3>${dateLabel(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        <div class="day-sum"><div id="day-animal"></div>
          <div><div class="big ${selTotal < 0 ? 'neg' : ''}">${ml(selTotal)}</div>
          <p>${tt('history.ofGoal', { pct: Math.max(0, Math.round((selTotal / selGoal) * 100)), goal: liters(selGoal) })}${st.reached(sel) ? tt('history.done') : ''}</p></div></div>
        <button class="btn soft small" data-act="catalog" data-day="${sel}">${sel === t ? tt('history.add') : tt('history.addLater')}</button>
        <div>${entries.length ? entries.map((e) => {
          const d = st.drink(e.d);
          const h = st.hyd(e.ml, e.pct);
          const opt = e.opt ? MILK_OPTIONS.find((o) => o.id === e.opt)?.name : '';
          return html`<button class="row" data-act="entry" data-id="${e.id}">${icon(d)}<span class="grow"><span class="t">${st.entryName(e)}</span>
            <span class="s">${fmt(e.ml)} ml${opt ? ` · ${opt}` : ''} · ${timeOf(e.t)}</span></span><span class="v ${h < 0 ? 'neg' : ''}">${signed(h)}</span></button>`;
        }) : html`<p class="empty-note">${tt('history.empty')}</p>`}</div>
      </div>
      <div class="stats">
        <div class="stat"><b>${streak}</b><span>${tt('history.streak')}</span></div>
        <div class="stat"><b>${hist.longest}</b><span>${tt('history.longest')}</span></div>
        <div class="stat"><b>${hist.fullWeeks}</b><span>${tt('history.fullWeeks')}</span></div>
        <div class="stat"><b>${liters(hist.avg)}</b><span>${tt('history.avg')}</span></div>
        <div class="stat"><b>${hist.hits}/${hist.days}</b><span>${tt('history.hits')}</span></div>
        <div class="stat"><b>${S().animals.unlocked.length}/${ANIMALS.length}</b><span>${tt('history.animals')}</span></div>
      </div>
      <div class="card mt">
        <div class="seg">${[['tage', tt('history.days')], ['wochen', tt('history.weeks')], ['monate', tt('history.months')]].map(([k, n]) => html`<button class="${H.mode === k ? 'on' : ''}" data-act="h-mode" data-m="${k}">${n}</button>`)}</div>
        ${chart()}
      </div>
    </div></section>`);
  const dayAnimal = $('#day-animal');
  mountAnimal(dayAnimal, animal(), Math.max(0, selTotal / selGoal), { happy: st.reached(sel), bubbles: false });
}

function chart() {
  const t = st.today();
  let bars = [], title = '';
  if (H.mode === 'tage') {
    const end = st.addDays(t, -7 * H.off);
    for (let i = 6; i >= 0; i--) {
      const k = st.addDays(end, -i);
      bars.push({ v: st.totalOn(k), goal: st.goalOn(k), label: WD()[st.weekday(k)], cur: k === t, hit: st.reached(k) });
    }
    title = H.off === 0 ? tt('history.last7') : `${dateLabel(st.addDays(end, -6), { day: 'numeric', month: 'short' })} – ${dateLabel(end, { day: 'numeric', month: 'short' })}`;
  } else if (H.mode === 'wochen') {
    const thisMon = st.mondayOf(t);
    for (let i = 7; i >= 0; i--) {
      const mon = st.addDays(thisMon, -7 * (i + 8 * H.off));
      let sum = 0, n = 0, hits = 0, goal = 0;
      for (let j = 0; j < 7; j++) { const k = st.addDays(mon, j); if (k > t) break; sum += st.totalOn(k); goal += st.goalOn(k); n++; if (st.reached(k)) hits++; }
      bars.push({ v: n ? Math.round(sum / n) : 0, goal: n ? goal / n : st.goalOn(t), label: tt('history.weekLabel', { d: +mon.slice(8), m: +mon.slice(5, 7) }), sub: n ? `${hits}/${n}` : '', cur: mon === thisMon, hit: n === 7 && hits === 7 });
    }
    title = tt('history.weekTitle');
  } else {
    const d = st.parseKey(t.slice(0, 7) + '-01');
    d.setMonth(d.getMonth() - 6 * H.off);
    for (let i = 5; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1, 12);
      const first = st.keyOf(m);
      let sum = 0, n = 0, goal = 0;
      for (let k = first; k.slice(0, 7) === first.slice(0, 7) && k <= t; k = st.addDays(k, 1)) { sum += st.totalOn(k); goal += st.goalOn(k); n++; }
      bars.push({ v: n ? Math.round(sum / n) : 0, goal: n ? goal / n : st.goalOn(t), label: fmtDate(m, { month: 'short' }).replace('.', ''), cur: i === 0 && H.off === 0, hit: n && sum / n >= goal / n });
    }
    title = tt('history.monthTitle');
  }
  const W = 340, Hh = 210, top = 34, base = 180;
  const max = Math.max(...bars.map((b) => b.v), ...bars.map((b) => b.goal), 1) * 1.05;
  const bw = (W - 20) / bars.length;
  const y = (v) => base - (Math.max(0, v) / max) * (base - top);
  const goalNow = bars[bars.length - 1].goal;
  const svg = `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(title)}">
    ${bars.map((b, i) => {
      const x = 10 + i * bw + bw * 0.14, w = bw * 0.72, yy = y(b.v), h = Math.max(b.v > 0 ? 4 : 0, base - yy);
      return `<rect class="bar ${b.hit ? '' : 'miss'}" x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="8"/>
        ${b.v ? `<text class="lbl" x="${(x + w / 2).toFixed(1)}" y="${(base - h - 7).toFixed(1)}">${liters(b.v, 1).replace('\u00a0', '')}</text>` : ''}
        <text class="ax ${b.cur ? 'cur' : ''}" x="${(x + w / 2).toFixed(1)}" y="${base + 18}">${b.label}</text>
        ${b.sub ? `<text class="ax" x="${(x + w / 2).toFixed(1)}" y="${base + 30}">${b.sub}</text>` : ''}`;
    }).join('')}
    <line class="goal" x1="6" x2="${W - 6}" y1="${y(goalNow).toFixed(1)}" y2="${y(goalNow).toFixed(1)}"/></svg>`;
  return html`<div class="chart-nav"><button class="nav-btn" data-act="h-off" data-n="1" aria-label="${tt('history.earlier')}">‹</button><h3>${title}</h3>
    <button class="nav-btn" data-act="h-off" data-n="-1" ${H.off === 0 ? 'disabled' : ''} aria-label="${tt('history.later')}">›</button></div>${raw(svg)}`;
}

/* ================================================================== drinks view */
function renderDrinks() {
  const q = st.quickDrinks();
  const all = st.allDrinks();
  const quick = new Set(S().drinks.quick);
  setHTML(app, html`<section class="view">
    ${topBar(tt('drinks.title'), 'settings', html`<button class="icon-btn" data-act="drink-new" aria-label="${tt('drinks.newAria')}">＋</button>`)}
    <div class="scroll">
      <p class="lead">${tt('drinks.lead')}</p>
      <div class="sec-title">${tt('drinks.quick')}</div>
      <div class="card">${q.length ? q.map((d, i) => html`<div class="row">${icon(d)}<span class="grow"><span class="t">${d.name}</span></span>
        <span class="move"><button data-act="q-move" data-id="${d.id}" data-n="-1" ${i === 0 ? 'disabled' : ''} aria-label="${tt('drinks.up')}">▲</button>
        <button data-act="q-move" data-id="${d.id}" data-n="1" ${i === q.length - 1 ? 'disabled' : ''} aria-label="${tt('drinks.down')}">▼</button></span>
        <button class="star on" data-act="q-toggle" data-id="${d.id}" aria-label="${tt('drinks.unstar')}">${raw(ICON.star)}</button></div>`) : html`<p class="empty-note">${tt('drinks.emptyQuick')}</p>`}</div>
      ${CATEGORIES.map((c) => {
        const ds = all.filter((d) => d.cat === c.id);
        return ds.length ? html`<div class="sec-title">${c.name}</div><div class="card">${ds.map((d) => html`<div class="row">
          <button class="row-btn" data-act="drink-edit" data-id="${d.id}">${icon(d)}<span class="grow"><span class="t">${d.name}</span>
          <span class="s">${d.custom ? tt('drinks.own') : d.edited ? tt('drinks.edited') : ''}${fmt(d.ml)} ml${d.abv ? tt('drinks.abv', { abv: dec(d.abv) }) : ''}</span></span>
          <span class="pct ${d.pct < 0 ? 'neg' : ''}">${pctTxt(d.pct)}</span></button>
          <button class="star ${quick.has(d.id) ? 'on' : ''}" data-act="q-toggle" data-id="${d.id}" aria-label="${tt('drinks.star')}">${raw(ICON.star)}</button></div>`)}</div>` : '';
      })}
    </div></section>`);
}

/* ================================================================== animals view */
function renderAnimals() {
  const s = S();
  const streak = st.currentStreak();
  const pending = st.pendingRewards();
  const toNext = 7 - (streak % 7);
  setHTML(app, html`<section class="view">
    ${topBar(tt('animals.title'))}
    <div class="scroll">
      <div class="card">
        ${pending ? html`<h2>${tt('animals.waiting')}</h2><p>${tt('animals.earned', { n: pending })}</p>
          <div class="btns"><button class="btn" data-act="reward">${tt('animals.claim')}</button></div>`
          : html`<h2>${tt('animals.streak', { n: streak })}</h2>
          <p>${th('animals.howTo', { n: toNext, days: tt('common.days', { n: toNext }) })}</p>
          <div class="progress" id="prog"><i></i></div>`}
      </div>
      <div class="zoo">${ANIMALS.map((a) => {
        const un = s.animals.unlocked.includes(a.id);
        return html`<button class="${un ? '' : 'locked'} ${s.animals.active === a.id ? 'active' : ''}" data-act="${un ? 'animal-use' : 'animal-locked'}" data-id="${a.id}">
          <span class="zoo-a" data-a="${a.id}"></span>${s.animals.active === a.id ? html`<span class="badge">${tt('animals.active')}</span>` : ''}
          ${un ? '' : html`<span class="lock">${raw(ICON.lock)}</span>`}<span class="nm">${un ? a.name : '???'}</span></button>`;
      })}</div>
      <p class="foot-note">${tt('animals.collected', { n: s.animals.unlocked.length, total: ANIMALS.length })}${s.animals.granted > ANIMALS.length - 1 ? tt('animals.trophies', { n: s.animals.granted - ANIMALS.length + 1 }) : ''}</p>
    </div></section>`);
  $$('.zoo-a').forEach((el) => mountAnimal(el, animalById(el.dataset.a), 0.62, { bubbles: false }));
  const p = $('#prog i');
  if (p) requestAnimationFrame(() => p.style.setProperty('--p', `${((streak % 7) / 7) * 100}%`));
}

/* ================================================================== reward */
function openReward() {
  if (st.pendingRewards() < 1) return;
  openSheet(html`<div class="center"><h2 class="big-title">${tt('reward.title')}</h2>
    <p class="lead">${tt('reward.lead')}</p>
    <div class="gift-stage"><button data-act="gift-open" aria-label="${tt('reward.open')}">${raw(ICON.gift)}</button></div></div>`, { onClose: () => (view === 'home' ? updateHome(false) : rerender()) });
  sheetActions = {
    'gift-open': () => {
      const g = $('.gift');
      if (!g || g.classList.contains('open')) return;
      const res = st.claimRandomReward();   // claimed right away, so closing the sheet loses nothing
      if (!res.ok) return;
      g.classList.remove('shake'); g.classList.add('open');
      confetti(70); blub(S().settings.sound, true);
      setTimeout(() => {
        if (!res.id) {
          setHTML(sheetBody(), html`<div class="reveal"><h2 class="big-title">${tt('reward.trophy')}</h2>
            <p class="lead">${tt('reward.trophyLead', { n: ANIMALS.length })}</p>
            <button class="btn" data-act="sheet-close">${tt('reward.keepGoing')}</button></div>`);
          return;
        }
        const a = animalById(res.id);
        setHTML(sheetBody(), html`<div class="reveal"><div id="rev" class="mystery"></div>
          <h2 class="big-title" id="rev-t">${tt('reward.who')}</h2><p class="lead" id="rev-d">${tt('reward.soon')}</p>
          <div id="rev-b" class="rev-b"><button class="btn" data-act="animal-use" data-id="${a.id}">${tt('reward.use')}</button>
          <button class="btn danger" data-act="sheet-close">${tt('reward.later')}</button></div></div>`);
        const svg = mountAnimal($('#rev'), a, 0, { happy: true });
        setTimeout(() => { const r = $('#rev'); if (r) { r.classList.add('show'); setLevel(svg, 0.7); } }, 900);
        setTimeout(() => {
          const t = $('#rev-t');
          if (!t) return;
          t.textContent = tt('reward.hello', { name: a.name });
          $('#rev-d').textContent = tt('reward.new', { desc: a.desc });
          $('#rev-b').classList.add('show');
          confetti(60); blub(S().settings.sound, true);
        }, 2300);
      }, 900);
    },
  };
}

/* ================================================================== settings */
function renderSettings() {
  const s = S();
  const p = s.profile || {};
  const sexName = p.sex ? tt(`sex.${p.sex}`) : '';
  const act = p.activity in [0, 1, 2] ? tt(`activity.${p.activity}`) : '';
  const langName = { de: 'Deutsch', en: 'English' };
  setHTML(app, html`<section class="view">
    ${topBar(tt('settings.title'))}
    <div class="scroll">
      <div class="sec-title">${tt('settings.you')}</div>
      <div class="card">
        <button class="set-row" data-act="profile"><span class="grow"><span class="t">${p.name || tt('settings.profile')}</span>
          <span class="s">${tt('settings.profileSub', { sex: sexName, age: p.age, height: p.height, weight: p.weight, act })}</span></span><span class="chev">›</span></button>
        <button class="set-row" data-act="goal"><span class="grow"><span class="t">${tt('settings.goal')}</span><span class="s">${tt('settings.goalSub', { goal: liters(st.calcGoal(p)) })}</span></span><span class="val">${liters(st.goalOn(st.today()))}</span><span class="chev">›</span></button>
      </div>
      <div class="sec-title">${tt('settings.app')}</div>
      <div class="card">
        <button class="set-row" data-act="go" data-v="drinks"><span class="grow"><span class="t">${tt('settings.drinks')}</span><span class="s">${tt('settings.drinksSub')}</span></span><span class="chev">›</span></button>
        <button class="set-row" data-act="go" data-v="animals"><span class="grow"><span class="t">${tt('settings.animals')}</span><span class="s">${tt('settings.animalsSub', { n: s.animals.unlocked.length, total: ANIMALS.length })}</span></span><span class="chev">›</span></button>
        <label class="set-row"><span class="grow"><span class="t">${tt('settings.dayStart')}</span><span class="s">${tt('settings.dayStartSub')}</span></span>
          <select class="input" id="set-daystart">${[0, 1, 2, 3, 4, 5].map((h) => html`<option value="${h}" ${s.settings.dayStart === h ? 'selected' : ''}>${h}:00</option>`)}</select></label>
        <label class="set-row"><span class="grow"><span class="t">${tt('settings.sound')}</span><span class="s">${tt('settings.soundSub')}</span></span><input type="checkbox" class="toggle" id="set-sound" ${s.settings.sound ? 'checked' : ''}></label>
        <label class="set-row"><span class="grow"><span class="t">${tt('settings.lang')}</span></span>
          <select class="input" id="set-lang">${['', ...LANGS].map((l) => html`<option value="${l}" ${s.settings.lang === l ? 'selected' : ''}>${l ? langName[l] : tt('settings.langSystem')}</option>`)}</select></label>
      </div>
      ${isNative() ? html`<div class="sec-title">${tt('settings.otherApps')}</div><div class="card">${adxCard()}</div>` : ''}
      <div class="sec-title">${tt('settings.reminders')}</div>
      <div class="card">${reminderCard(s.settings.push)}</div>
      <div class="sec-title">${tt('settings.data')}</div>
      <div class="card">
        <p>${tt('settings.dataLead')}${s.settings.lastBackup ? tt('settings.lastBackup', { date: fmtDate(new Date(s.settings.lastBackup)) }) : tt('settings.noBackup')}</p>
        <div class="btns"><button class="btn soft small" data-act="backup-file">${tt('settings.backupFile')}</button><button class="btn soft small" data-act="backup-text">${tt('settings.backupText')}</button></div>
        <div class="btns"><button class="btn ghost small" data-act="restore">${tt('settings.restore')}</button></div>
        <div class="btns"><button class="btn danger small" data-act="wipe">${tt('settings.wipe')}</button></div>
      </div>
      <p class="foot-note">${tt('settings.foot1', { n: s.entries.length })}<br>${tt('settings.foot2')}<br>${tt('settings.by')} <a class="link" href="https://github.com/zissis2019" target="_blank" rel="noopener noreferrer">zissis2019</a> · <a class="link" href="${CONFIG.privacy}" target="_blank" rel="noopener noreferrer">${tt('settings.privacy')}</a> · <a class="link" href="mailto:${CONFIG.contact}">${tt('settings.contact')}</a></p>
    </div></section>`);
  bindAdxCard();
  $('#set-daystart').onchange = (e) => st.setSetting('dayStart', +e.target.value);
  $('#set-sound').onchange = (e) => st.setSetting('sound', e.target.checked);
  $('#set-lang').onchange = (e) => { st.setSetting('lang', e.target.value); rerender(); };
  const tog = $('#set-push');
  if (tog) {
    tog.onchange = async () => {
      tog.disabled = true;
      try {
        if (tog.checked) { await push.enable(); toast(tt('settings.remindersOn')); } else { await push.disable(); toast(tt('settings.remindersOff')); }
      } catch (err) { if (tog.checked) await push.disable().catch(() => {}); toast(err.message, null, 6000); }
      rerender();
    };
  }
  $$('[data-push]').forEach((sel) => {
    sel.onchange = () => {
      st.setPush({ [sel.dataset.push]: +sel.value });
      push.sync(true).then(() => toast(tt('common.saved'))).catch(() => toast(tt('settings.savedOffline')));
      rerender();
    };
  });
}

/** Apps that send drinks to Schlabber (ADX), and what each of their drinks counts as here. */
function adxCard() {
  return html`<h3>${tt('adx.receiveFrom')}</h3>${adxSendersPart()}<h3 class="adx-h">${tt('adx.sendTo')}</h3>${adxTargetsPart()}`;
}

const TARGET_STATES = ['CONNECTED', 'NEEDS_RECONNECT', 'WAITING_FOR_APPROVAL', 'UNSUPPORTED_VERSION', 'NOT_INSTALLED', 'REVOKED', 'DISCONNECTED'];
const targetState = (state) => (TARGET_STATES.includes(state) ? tt(`adx.state.${state}`) : state);

/** Apps Schlabber can send to: installed receivers and earlier targets, else a suggestion. */
function adxTargetsPart() {
  const targets = adx.sendTargets();
  const rows = new Map(adx.installedReceivers().map((r) => [r.packageName, { ...r, state: 'DISCONNECTED', queued: 0 }]));
  for (const t of targets) if (t.state !== 'DISCONNECTED' || rows.has(t.packageName)) rows.set(t.packageName, { ...rows.get(t.packageName), ...t, label: t.label || rows.get(t.packageName)?.label || t.packageName });
  if (!rows.size) {
    return html`<p>${tt('adx.suggest')} ${adx.KNOWN_RECEIVERS.map((k) => html`<a class="link" href="market://details?id=${k.packageName}">${k.label}</a> (${tt(k.aboutKey)})`)}.</p>`;
  }
  return [...rows.values()].map((r) => {
    const on = r.state !== 'DISCONNECTED' && r.state !== 'REVOKED';
    const waiting = on && r.queued > 0 ? tt('adx.waiting', { n: r.queued }) : '';
    const buttons = on
      ? html`${r.state === 'CONNECTED' ? html`<button class="btn soft small" data-act="adx-backfill" data-pkg="${r.packageName}">${tt('adx.backfill')}</button>` : html`<button class="btn soft small" data-act="adx-connect" data-pkg="${r.packageName}">${tt('adx.reconnect')}</button>`}
          <button class="btn ghost small" data-act="adx-stop" data-pkg="${r.packageName}">${tt('adx.off')}</button>`
      : html`<button class="btn soft small" data-act="adx-connect" data-pkg="${r.packageName}" ${r.supported === false ? 'disabled' : ''}>${tt('adx.connect')}</button>`;
    return html`<div class="set-row"><span class="grow"><span class="t">${r.label}</span><span class="s">${targetState(r.state)}${waiting}</span></span></div>
      <div class="btns">${buttons}</div>`;
  });
}

function adxSendersPart() {
  const list = adx.knownSenders();
  if (!list.length) {
    return html`<p>${tt('adx.sendersEmpty')}</p>`;
  }
  const drinks = st.allDrinks();
  return list.map((sender) => {
    const on = sender.state === 'APPROVED';
    const rows = sender.streams.filter((x) => x.accepted).flatMap((stream) => {
      const subs = new Map(stream.subs.map((x) => [x.key, x.label || x.key]));
      for (const e of S().entries) if (e.src && e.src.a === sender.packageName && e.src.s === stream.key && !subs.has(e.src.u || '')) subs.set(e.src.u || '', adx.subLabel(stream, e.src.u));
      if (!subs.size) subs.set('', stream.name);
      return [...subs].map(([sub, label]) => {
        const m = adx.mappingFor(sender.packageName, stream.key, sub);
        const data = html`data-a="${sender.packageName}" data-s="${stream.key}" data-u="${sub}"`;
        return html`<div class="set-row adx-row"><span class="grow"><span class="t">${label}</span>${label === stream.name ? '' : html`<span class="s">${stream.name}</span>`}</span>
          <select class="input" data-adx="d" ${data} aria-label="${tt('adx.drinkAria')}">${drinks.map((d) => html`<option value="${d.id}" ${d.id === m.d ? 'selected' : ''}>${d.name}</option>`)}</select>
          <input class="input adx-ml" type="number" inputmode="numeric" min="10" max="2000" step="10" value="${m.ml}" data-adx="ml" ${data} aria-label="${tt('adx.mlAria')}"><span class="s">ml</span></div>`;
      });
    });
    return html`<div class="set-row"><span class="grow"><span class="t">${sender.label}</span><span class="s">${on ? tt('adx.senderOn') : tt('adx.senderOff')}</span></span>
        ${on ? html`<button class="btn ghost small adx-revoke" data-act="adx-revoke" data-pkg="${sender.packageName}" data-label="${sender.label}">${tt('adx.revoke')}</button>` : ''}</div>
      ${rows}`;
  });
}

function bindAdxCard() {
  $$('[data-adx]').forEach((el) => {
    el.onchange = () => {
      const { a, s, u } = el.dataset;
      const row = el.closest('.adx-row');
      const d = $('[data-adx="d"]', row).value;
      let ml = +$('[data-adx="ml"]', row).value;
      if (el.dataset.adx === 'd') ml = st.drink(d)?.ml || ml;   // a new drink starts with its usual glass
      st.setAdxMap(a, s, u, { d, ml });
      toast(tt('adx.mapSaved'));
      rerender();
    };
  });
}

async function adxBackfill(pkg) {
  try {
    const n = await adx.backfill(pkg);
    toast(n ? tt('adx.backfillQueued') : tt('adx.backfillNone'));
  } catch (err) { toast(err.message || tt('common.failed'), null, 6000); }
  rerender();
}

function openAdxRevoke(pkg, label) {
  openSheet(html`<div class="center"><h2 class="big-title">${tt('adx.revokeTitle', { label })}</h2>
    <p class="lead">${tt('adx.revokeLead', { label })}</p>
    <button class="btn danger" data-act="adx-revoke-go">${tt('adx.revoke')}</button></div>`);
  sheetActions = { 'adx-revoke-go': async () => { await adx.revoke(pkg).catch(() => {}); closeSheet(true); toast(tt('adx.revoked', { label })); rerender(); } };
}

function reminderCard(p) {
  const state = push.pushState();
  const note = html`<p class="small-note">${tt(isNative() ? 'remind.noteNative' : 'remind.noteWeb')}</p>`;
  if (state === 'needs-homescreen') return html`<p>${tt('remind.homescreen')}</p>`;
  if (state === 'unsupported') return html`<p>${tt('remind.unsupported')}</p>`;
  if (state === 'denied' && !p.on) return html`<p>${tt('remind.denied')}</p>`;
  const opt = (k, vals, label) => html`<select class="input" data-push="${k}" aria-label="${k}">${vals.map((v) => html`<option value="${v}" ${p[k] === v ? 'selected' : ''}>${label(v)}</option>`)}</select>`;
  const hours = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  return html`<label class="set-row"><span class="grow"><span class="t">${tt('remind.toggle')}</span><span class="s">${tt('remind.toggleSub')}</span></span>
      <input type="checkbox" class="toggle" id="set-push" ${p.on ? 'checked' : ''}></label>
    ${p.on ? html`<div class="set-row"><span class="grow"><span class="t">${tt('remind.from')}</span></span>${opt('from', hours(5, 14), (h) => `${h}:00`)}</div>
      <div class="set-row"><span class="grow"><span class="t">${tt('remind.to')}</span></span>${opt('to', hours(15, 23), (h) => `${h}:00`)}</div>
      <div class="set-row"><span class="grow"><span class="t">${tt('remind.every')}</span></span>${opt('every', [60, 90, 120, 180], (m) => (m === 90 ? tt('remind.h90') : tt('remind.hours', { n: m / 60 })))}</div>
      <div class="btns"><button class="btn soft small" data-act="push-test">${tt('remind.test')}</button></div>` : ''}
    ${note}`;
}

function openGoal() {
  let g = st.goalOn(st.today());
  const rec = st.calcGoal(S().profile);
  const draw = () => setHTML(sheetBody(), html`
    <div class="sheet-head"><div class="grow"><h2>${tt('goal.title')}</h2><p>${tt('goal.lead')}</p></div><button class="close" data-act="sheet-close" aria-label="${tt('common.close')}">✕</button></div>
    <div class="stepper"><button data-act="g-step" data-n="-50">−</button><output>${fmt(g)}<small> ml</small></output><button data-act="g-step" data-n="50">+</button></div>
    <div class="chips">${[1500, 1800, 2000, 2200, 2500, 3000].map((v) => html`<button class="chip ${g === v ? 'on' : ''}" data-act="g-set" data-n="${v}">${liters(v)}</button>`)}
      <button class="chip ${g === rec ? 'on' : ''}" data-act="g-set" data-n="${rec}">${tt('goal.rec', { goal: liters(rec) })}</button></div>
    <div class="btns"><button class="btn" data-act="g-save">${tt('common.save')}</button></div>`);
  openSheet('');
  draw();
  sheetActions = {
    'g-step': (el) => { g = Math.min(6000, Math.max(500, g + +el.dataset.n)); draw(); },
    'g-set': (el) => { g = +el.dataset.n; draw(); },
    'g-save': () => { st.setGoal(g); closeSheet(); rerender(); toast(tt('goal.new', { goal: liters(g) })); },
  };
}

function openProfile() {
  const p = { ...S().profile };
  const draw = () => {
    const rec = st.calcGoal(p);
    setHTML(sheetBody(), html`
      <div class="sheet-head"><div class="grow"><h2>${tt('profile.title')}</h2></div><button class="close" data-act="sheet-close" aria-label="${tt('common.close')}">✕</button></div>
      <label class="field"><span>${tt('profile.name')}</span><input class="input" id="pf-name" maxlength="30" value="${p.name}" autocomplete="off"></label>
      <div class="field"><span>${tt('profile.sex')}</span><div class="chips">${['w', 'm', 'd'].map((k) => [k, tt(`sex.${k}`)]).map(([k, n]) => html`<button class="chip ${p.sex === k ? 'on' : ''}" data-act="pf" data-k="sex" data-v="${k}">${n}</button>`)}</div></div>
      ${[['age', tt('profile.age'), tt('unit.years'), 12, 99], ['height', tt('profile.height'), 'cm', 120, 220], ['weight', tt('profile.weight'), 'kg', 35, 200]].map(([k, n, u, mn, mx]) => html`
        <div class="field"><span>${n}: ${p[k]} ${u}</span><input type="range" min="${mn}" max="${mx}" value="${p[k]}" data-range="${k}" aria-label="${n}"></div>`)}
      <div class="field"><span>${tt('profile.activity')}</span><div class="chips">${[tt('profile.act0'), tt('profile.act1'), tt('profile.act2')].map((n, i) => html`<button class="chip ${p.activity === i ? 'on' : ''}" data-act="pf" data-k="activity" data-v="${i}">${n}</button>`)}</div></div>
      <p class="preview">${th('profile.rec', { goal: liters(rec) })}</p>
      <button class="btn" data-act="pf-save" data-goal="1">${tt('profile.saveGoal')}</button>
      <button class="btn danger" data-act="pf-save">${tt('profile.saveOnly')}</button>`);
    const nm = $('#pf-name'); nm.oninput = () => { p.name = nm.value; };
    $$('[data-range]').forEach((r) => {
      r.oninput = () => { p[r.dataset.range] = +r.value; r.previousElementSibling.textContent = `${r.getAttribute('aria-label')}: ${r.value} ${{ age: tt('unit.years'), height: 'cm', weight: 'kg' }[r.dataset.range]}`; };
      r.onchange = draw;
    });
  };
  openSheet('');
  draw();
  sheetActions = {
    pf: (el) => { p[el.dataset.k] = el.dataset.k === 'activity' ? +el.dataset.v : el.dataset.v; draw(); },
    'pf-save': (el) => { st.setProfile(p, el.dataset.goal ? st.calcGoal(p) : null); closeSheet(); rerender(); toast(tt('common.saved')); },
  };
}

/* ---------- backup */
async function backupFile() {
  const text = st.exportBackup();
  const name = tt('backup.fileName', { day: st.today() });
  const file = new File([text], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: tt('backup.title') });
      toast(tt('backup.created'));
      afterChange();
      return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(tt('backup.downloaded'));
  afterChange();
}
async function backupText() {
  const text = st.exportBackup();
  try { await navigator.clipboard.writeText(text); toast(tt('backup.copied')); }
  catch { toast(tt('backup.copyFailed')); }
  afterChange();
}
function openRestore() {
  openSheet(html`<div class="sheet-head"><div class="grow"><h2>${tt('restore.title')}</h2><p>${tt('restore.lead')}</p></div><button class="close" data-act="sheet-close" aria-label="${tt('common.close')}">✕</button></div>
    <label class="btn soft">${tt('restore.file')}<input type="file" id="rs-file" accept="application/json,.json" class="sr"></label>
    <div class="opt-title">${tt('restore.orText')}</div>
    <textarea class="input" id="rs-text" placeholder="{&quot;app&quot;:&quot;schlabber&quot;, …}" spellcheck="false"></textarea>
    <div class="btns"><button class="btn" data-act="rs-go">${tt('restore.go')}</button></div>
    <p class="preview" id="rs-msg" hidden></p>`);
  const run = (text) => {
    const msg = $('#rs-msg');
    try {
      const n = st.importBackup(text);
      closeSheet(); rerender();
      toast(n ? tt('restore.done', { n }) : tt('restore.nothing'));
    } catch (e) { msg.hidden = false; msg.textContent = e.message; }
  };
  $('#rs-file').onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > st.MAX_IMPORT) { const m = $('#rs-msg'); m.hidden = false; m.textContent = tt('errors.fileTooBig'); return; }
    f.text().then(run);
  };
  sheetActions = { 'rs-go': () => run($('#rs-text').value) };
}
function openWipe() {
  openSheet(html`<div class="center"><h2 class="big-title">${tt('wipe.title')}</h2>
    <p class="lead">${tt('wipe.lead')}</p>
    <button class="btn" data-act="backup-file">${tt('wipe.backupFirst')}</button>
    <button class="btn danger" data-act="wipe-go">${tt('wipe.go')}</button></div>`);
  sheetActions = { 'wipe-go': async () => { await push.disable().catch(() => {}); st.resetAll(); closeSheet(true); show('onboard'); } };
}

/* ================================================================== onboarding */
const OB = { step: 0, p: { name: '', sex: null, age: 28, height: 170, weight: 65, activity: 1 }, goal: null };
const OB_STEPS = 8;
function renderOnboard() {
  const p = OB.p;
  const step = OB.step;
  const dots = html`<div class="dots">${Array.from({ length: OB_STEPS }, (_, i) => html`<i class="${i <= step ? 'on' : ''}"></i>`)}</div>`;
  const foot = (ok, label = tt('common.next')) => html`<div class="foot">${step > 0 ? html`<button class="btn ghost" data-act="ob-back" aria-label="${tt('common.back')}">${raw(ICON.back)}</button>` : ''}
    <button class="btn" data-act="ob-next" ${ok ? '' : 'disabled'}>${label}</button></div>`;
  const range = (k, mn, mx, unit) => html`<div class="bigval"><span id="ob-v">${p[k]}</span><small> ${unit}</small></div>
    <div class="stepper"><button data-act="ob-step" data-k="${k}" data-n="-1">−</button><input type="range" min="${mn}" max="${mx}" value="${p[k]}" id="ob-range" aria-label="${unit}"><button data-act="ob-step" data-k="${k}" data-n="1">+</button></div>`;
  let body;
  switch (step) {
    case 0: body = html`<div id="ob-animal" class="hero-animal"></div><h1>${tt('onboard.hello')}</h1>
      <p class="lead">${tt('onboard.helloLead')}</p>`; break;
    case 1: body = html`<h1>${tt('onboard.name')}</h1><p class="lead">${tt('onboard.nameLead')}</p>
      <input class="input name-input" id="ob-name" maxlength="30" value="${p.name}" placeholder="${tt('onboard.namePh')}" autocomplete="given-name">`; break;
    case 2: body = html`<h1>${tt('onboard.sex')}</h1><p class="lead">${tt('onboard.sexLead')}</p>
      <div class="choice">${[['w', tt('sex.w'), '👩'], ['m', tt('sex.m'), '👨'], ['d', tt('sex.d'), '🧑']].map(([k, n, e]) => html`<button class="${p.sex === k ? 'on' : ''}" data-act="ob-set" data-k="sex" data-v="${k}"><span class="emo">${e}</span>${n}</button>`)}</div>`; break;
    case 3: body = html`<h1>${tt('onboard.age')}</h1>${range('age', 12, 99, tt('unit.years'))}`; break;
    case 4: body = html`<h1>${tt('onboard.height')}</h1>${range('height', 120, 220, 'cm')}`; break;
    case 5: body = html`<h1>${tt('onboard.weight')}</h1>${range('weight', 35, 200, 'kg')}`; break;
    case 6: body = html`<h1>${tt('onboard.activity')}</h1><p class="lead">${tt('onboard.activityLead')}</p>
      <div class="choice">${[[tt('onboard.act0'), tt('onboard.act0s'), '🛋️'], [tt('onboard.act1'), tt('onboard.act1s'), '🚶'], [tt('onboard.act2'), tt('onboard.act2s'), '🏃']].map(([n, s, e], i) => html`<button class="${p.activity === i ? 'on' : ''}" data-act="ob-set" data-k="activity" data-v="${i}"><span class="emo">${e}</span><span>${n}<small>${s}</small></span></button>`)}</div>`; break;
    default: {
      const rec = st.calcGoal(p);
      if (OB.goal == null) OB.goal = rec;
      body = html`<h1>${p.name ? tt('onboard.goalNamed', { name: p.name }) : tt('onboard.goal')}</h1>
        <div class="bigval">${liters(OB.goal)}</div>
        <div class="stepper"><button data-act="ob-goal" data-n="-50">−</button><span class="lead">${fmt(OB.goal)} ml</span><button data-act="ob-goal" data-n="50">+</button></div>
        <div class="explain">${th('onboard.explain', { weight: p.weight, height: p.height, age: p.age, perKg: p.age < 30 ? 30 : p.age <= 55 ? 28 : 26 })}</div>`;
    }
  }
  const ok = step === 1 ? p.name.trim().length > 0 : step === 2 ? !!p.sex : true;
  setHTML(app, html`<section class="view"><div class="ob">${dots}<div class="body">${body}</div>
    ${foot(ok, step === 0 ? tt('onboard.start') : step === OB_STEPS - 1 ? tt('onboard.done') : tt('common.next'))}</div></section>`);
  if (step === 0) { const svg = mountAnimal($('#ob-animal'), ANIMALS[0], 0); setTimeout(() => setLevel(svg, 0.6), 300); }
  const nm = $('#ob-name');
  if (nm) { nm.focus(); nm.oninput = () => { p.name = nm.value; $('[data-act="ob-next"]').disabled = !nm.value.trim(); }; nm.onkeydown = (e) => { if (e.key === 'Enter' && nm.value.trim()) obNext(); }; }
  const r = $('#ob-range');
  if (r) {
    const k = { 3: 'age', 4: 'height', 5: 'weight' }[step];
    r.oninput = () => { p[k] = +r.value; $('#ob-v').textContent = r.value; };
  }
}
function obNext() {
  if (OB.step < OB_STEPS - 1) { OB.step++; if (OB.step === OB_STEPS - 1) OB.goal = null; renderOnboard(); return; }
  st.setProfile({ ...OB.p, name: OB.p.name.trim() }, OB.goal);
  OB.step = 0;
  show('home');
  confetti(50);
}

/* ================================================================== events */
let sheetActions = {};
const ACTIONS = {
  go: (el) => show(el.dataset.v),
  add: (el) => openAdd(el.dataset.id),
  catalog: (el) => openCatalog({ day: el.dataset.day || null }),
  entry: (el) => { const e = S().entries.find((x) => x.id === el.dataset.id); if (e) openAdd(null, { entry: e }); },
  'sheet-close': () => closeSheet(),
  dismiss: (el) => { st.dismiss(el.dataset.k, el.dataset.val || st.today()); afterChange(); },
  reward: () => openReward(),
  'drink-new': () => openDrinkEdit(null),
  'drink-edit': (el) => openDrinkEdit(el.dataset.id),
  'q-toggle': (el) => { st.toggleQuick(el.dataset.id); rerender(); },
  'q-move': (el) => { st.moveQuick(el.dataset.id, +el.dataset.n); rerender(); },
  'animal-use': (el) => { st.setActiveAnimal(el.dataset.id); closeSheet(true); show('home'); },
  'animal-locked': () => toast(tt('animals.locked')),
  'h-sel': (el) => { H.sel = el.dataset.d; rerender(); },
  'h-month': (el) => { H.month = el.dataset.m; rerender(); },
  'h-mode': (el) => { H.mode = el.dataset.m; H.off = 0; rerender(); },
  'h-off': (el) => { H.off = Math.max(0, H.off + +el.dataset.n); rerender(); },
  profile: () => openProfile(),
  goal: () => openGoal(),
  'backup-file': () => backupFile(),
  'backup-text': () => backupText(),
  restore: () => openRestore(),
  wipe: () => openWipe(),
  'adx-revoke': (el) => openAdxRevoke(el.dataset.pkg, el.dataset.label),
  'adx-connect': async (el) => {
    el.disabled = true;
    try {
      const t = await adx.connect(el.dataset.pkg);
      if (t.state === 'CONNECTED') toast(tt('adx.connected'), S().entries.length ? { label: tt('adx.backfill'), fn: () => adxBackfill(t.packageName) } : null, 8000);
      else if (t.state !== 'DISCONNECTED') toast(targetState(t.state));
    } catch (err) { toast(err.message || tt('adx.connectFailed'), null, 6000); }
    rerender();
  },
  'adx-backfill': (el) => adxBackfill(el.dataset.pkg),
  'adx-stop': async (el) => { await adx.stopSending(el.dataset.pkg).catch(() => {}); toast(tt('adx.stopped')); rerender(); },
  'push-test': async (el) => {
    el.disabled = true;
    try { await push.sync(true); await push.sendTest(); toast(tt('remind.testSent')); }
    catch (err) { toast(err.message || tt('common.failed'), null, 6000); }
    el.disabled = false;
  },
  'ob-next': () => obNext(),
  'ob-back': () => { OB.step = Math.max(0, OB.step - 1); renderOnboard(); },
  'ob-set': (el) => { OB.p[el.dataset.k] = el.dataset.k === 'activity' ? +el.dataset.v : el.dataset.v; renderOnboard(); },
  'ob-step': (el) => { const k = el.dataset.k, r = $('#ob-range'); OB.p[k] = Math.min(+r.max, Math.max(+r.min, OB.p[k] + +el.dataset.n)); r.value = OB.p[k]; $('#ob-v').textContent = OB.p[k]; },
  'ob-goal': (el) => { OB.goal = Math.min(5000, Math.max(1000, OB.goal + +el.dataset.n)); renderOnboard(); },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act;
  const inSheet = !!el.closest('.sheet-wrap');
  const fn = (inSheet && sheetActions[act]) || ACTIONS[act];
  if (fn) { e.preventDefault(); fn(el); }
});

/* ================================================================== start */
st.load();
// Reminders: keep the local snapshot fresh and tell the server when today's goal is reached.
const pushTick = () => { push.snapshot(); push.sync().catch(() => {}); };
st.onChange(pushTick);
show(S().profile ? 'home' : 'onboard');
pushTick();
// Drinks from other apps (Android app only): new entries refresh the view, new senders the settings.
adx.onSenders(() => { if (view === 'settings') rerender(); });
adx.startAdx(() => { if (view === 'home') { homeShown.total = null; updateHome(false); } else if (view !== 'onboard') rerender(); });

// Refresh at midnight / when coming back to the app.
let lastDay = st.today();
const tick = () => {
  const d = st.today();
  if (d !== lastDay) { lastDay = d; if (view === 'home') { homeShown.total = null; updateHome(false); } }
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); pushTick(); } });
setInterval(tick, 60000);

// Service worker: offline + update hint.
// Also on localhost:8766 = dev/serve.py --dist, to test the offline mode locally.
// Not in the Android app: its files ship inside the APK, an update is a new APK.
if (!isNative() && 'serviceWorker' in navigator && (location.protocol === 'https:' || (location.hostname === 'localhost' && location.port === '8766'))) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const ask = (w) => toast(tt('update.available'), { label: tt('update.reload'), fn: () => w.postMessage('skip') }, 15000);
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}
