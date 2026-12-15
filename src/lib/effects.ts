// Fire-and-forget effects outside the React tree: confetti, the goal banner, the blub sound and a
// number that counts up, the falling drop. Each adds its own short-lived element to <body> or writes one text node.

export const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function confetti(n = 90): void {
  if (reducedMotion()) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#36BFEF', '#FF8FA3', '#FFD84D', '#7BD88F', '#B39DDB', '#FF7A59'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    if (i % 3 === 0) p.className = 'round';
    p.style.setProperty('--x', Math.random() * 100 + 'vw');
    p.style.setProperty('--c', colors[i % colors.length]!);
    p.style.setProperty('--d', 1.8 + Math.random() * 1.6 + 's');
    p.style.setProperty('--delay', Math.random() * 0.5 + 's');
    p.style.setProperty('--dx', (Math.random() - 0.5) * 160 + 'px');
    p.style.setProperty('--r', (Math.random() - 0.5) * 1080 + 'deg');
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4200);
}

export function celebrate(text: string): void {
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

let ctx: AudioContext | undefined;
export function blub(on: boolean, big = false): void {
  if (!on) return;
  try {
    const Ctx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ac = (ctx = ctx || new Ctx());
    const notes = big ? [520, 660, 880, 1040] : [380, 620];
    notes.forEach((f, i) => {
      const t = ac.currentTime + i * (big ? 0.11 : 0.09);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 0.7, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(ac.destination);
      o.start(t); o.stop(t + 0.2);
    });
  } catch { /* audio not available */ }
}

/** Animate a number in an element. */
export function countTo(el: HTMLElement, from: number, to: number, render: (n: number) => string, ms = 900): void {
  if (reducedMotion() || from === to) { el.textContent = render(to); return; }
  const t0 = performance.now();
  const step = (now: number): void => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = render(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const DROP_SVG = '<svg viewBox="0 0 26 34"><path d="M13 1C7 9 2 15 2 21.5a11 11 0 0 0 22 0C24 15 19 9 13 1Z"/></svg>';

/** The drop that falls into the animal on the home screen (#stage) when a drink is added there. */
export function dropAnimation(): void {
  const stage = document.getElementById('stage');
  const svg = stage?.querySelector('svg');
  if (!stage || !svg || reducedMotion()) return;
  const d = document.createElement('div');
  d.className = 'drop';
  d.innerHTML = DROP_SVG;
  const r = svg.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  d.style.setProperty('--fall', Math.max(60, r.top - sr.top + r.height * 0.6) + 'px');
  stage.appendChild(d);
  setTimeout(() => d.remove(), 700);
  setTimeout(() => { svg.classList.remove('bounce'); svg.getBoundingClientRect(); svg.classList.add('bounce'); }, 450);
}
