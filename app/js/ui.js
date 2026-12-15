// Small UI toolkit: escaping templates, icons, bottom sheet, toast, confetti, sound.
import { num, numDigits } from './i18n.js';

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
/** Trusted markup (our own SVG). Never pass user text here. */
export const raw = (s) => new Raw(String(s));
export const isRaw = (v) => v instanceof Raw;
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const part = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : v == null || v === false ? '' : esc(v));
/** Tagged template: every interpolation is escaped unless wrapped in raw(). */
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += part(v) + strings[i + 1]; });
  return new Raw(out);
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const setHTML = (el, tpl) => { el.innerHTML = tpl instanceof Raw ? tpl.s : esc(tpl); };

/* ------------------------------------------------------------------ format */
// Numbers follow the active language (i18n.js): 1.250 ml in German, 1,250 ml in English.
export const fmt = (n) => num(n);
export const ml = (n) => `${num(n)}\u00a0ml`;
export const liters = (n, digits = 2) => `${numDigits(n / 1000, digits)}\u00a0L`;
export const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + ml(Math.abs(n));
export const pctTxt = (p) => (p < 0 ? '−' : '') + Math.abs(p) + ' %';

/* ------------------------------------------------------------------ icons */
export const ICON = {
  paw: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="5.2" ry="4.4"/><ellipse cx="5.5" cy="10.5" rx="2.2" ry="2.8"/><ellipse cx="9.3" cy="6.2" rx="2.2" ry="2.9"/><ellipse cx="14.7" cy="6.2" rx="2.2" ry="2.9"/><ellipse cx="18.5" cy="10.5" rx="2.2" ry="2.8"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9q4.5-3 9 0t9 0M3 14q4.5-3 9 0t9 0M3 19q4.5-3 9 0t9 0"/><path d="M12 2.5c-1.8 2-2.6 3.3-2.6 4.4a2.6 2.6 0 0 0 5.2 0c0-1.1-.8-2.4-2.6-4.4Z" fill="currentColor" stroke="none"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10Zm2 0h6V8a3 3 0 0 0-6 0Z"/></svg>',
  star: '<svg viewBox="0 0 24 24" stroke-linejoin="round"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/></svg>',
  drop: '<svg viewBox="0 0 26 34"><path d="M13 1C7 9 2 15 2 21.5a11 11 0 0 0 22 0C24 15 19 9 13 1Z"/></svg>',
  gift: `<svg class="gift shake" viewBox="0 0 170 170">
    <g class="rays">${Array.from({ length: 12 }, (_, i) => `<path d="M85 95L${85 + 90 * Math.cos(i * Math.PI / 6 - .1)} ${95 + 90 * Math.sin(i * Math.PI / 6 - .1)}L${85 + 90 * Math.cos(i * Math.PI / 6 + .1)} ${95 + 90 * Math.sin(i * Math.PI / 6 + .1)}Z" fill="#FFD84D" opacity=".55"/>`).join('')}</g>
    <rect x="30" y="75" width="110" height="80" rx="10" fill="#36BFEF"/><rect x="77" y="75" width="16" height="80" fill="#FF6B8B"/>
    <g class="lid"><rect x="22" y="58" width="126" height="26" rx="8" fill="#5CCDF3"/><rect x="77" y="58" width="16" height="26" fill="#FF8FA3"/>
    <path d="M85 58c-10-22-38-26-36-10 1 8 20 10 36 10Zm0 0c10-22 38-26 36-10-1 8-20 10-36 10Z" fill="#FF6B8B"/></g></svg>`,
};

/* ------------------------------------------------------------------ sheet */
let sheetEl, onClose = null;
export function openSheet(tpl, { onClose: cb, cls = '' } = {}) {
  closeSheet(true);
  sheetEl = document.createElement('div');
  sheetEl.className = 'sheet-wrap';
  sheetEl.innerHTML = `<div class="scrim" data-act="sheet-close"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grip"></div><div class="sheet-body"></div></div>`;
  setHTML($('.sheet-body', sheetEl), tpl);
  document.body.appendChild(sheetEl);
  onClose = cb || null;
  dragToClose($('.sheet', sheetEl));
  requestAnimationFrame(() => requestAnimationFrame(() => sheetEl && sheetEl.classList.add('open')));
  return $('.sheet-body', sheetEl);
}
export const sheetBody = () => (sheetEl ? $('.sheet-body', sheetEl) : null);
export function closeSheet(instant = false) {
  if (!sheetEl) return;
  const el = sheetEl, cb = onClose;
  sheetEl = null; onClose = null;
  if (instant) el.remove();
  else { el.classList.remove('open'); setTimeout(() => el.remove(), 330); }
  if (cb) cb();
}
function dragToClose(sheet) {
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (sheet.scrollTop > 0 || e.target.closest('input, textarea, select, .quick, input[type=range]')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return;
    sheet.style.transition = ''; sheet.style.transform = '';
    if (dy > 110) closeSheet();
    y0 = null;
  });
}

/* ------------------------------------------------------------------ toast */
let toastEl, toastTimer;
export function toast(text, action, ms = 3800) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    document.body.appendChild(toastEl);
  }
  setHTML(toastEl, html`<span>${text}</span>${action ? html`<button type="button">${action.label}</button>` : ''}`);
  if (action) $('button', toastEl).onclick = () => { hideToast(); action.fn(); };
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}
export const hideToast = () => toastEl && toastEl.classList.remove('show');

/* ------------------------------------------------------------------ celebration */
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export function confetti(n = 90) {
  if (reduced()) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#36BFEF', '#FF8FA3', '#FFD84D', '#7BD88F', '#B39DDB', '#FF7A59'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    if (i % 3 === 0) p.className = 'round';
    p.style.setProperty('--x', Math.random() * 100 + 'vw');
    p.style.setProperty('--c', colors[i % colors.length]);
    p.style.setProperty('--d', 1.8 + Math.random() * 1.6 + 's');
    p.style.setProperty('--delay', Math.random() * 0.5 + 's');
    p.style.setProperty('--dx', (Math.random() - 0.5) * 160 + 'px');
    p.style.setProperty('--r', (Math.random() - 0.5) * 1080 + 'deg');
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4200);
}
export function celebrate(text) {
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

/* ------------------------------------------------------------------ sound */
let ctx;
export function blub(on, big = false) {
  if (!on) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = big ? [520, 660, 880, 1040] : [380, 620];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * (big ? 0.11 : 0.09);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 0.7, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + 0.2);
    });
  } catch { /* audio not available */ }
}

/** Animate a number in an element. */
export function countTo(el, from, to, render, ms = 900) {
  if (reduced() || from === to) { el.textContent = render(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = render(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
