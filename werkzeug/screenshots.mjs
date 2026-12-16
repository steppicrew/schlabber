#!/usr/bin/env node
// Play Store screenshots in every language of src/i18n/langs.ts, 1080x1920 (9:16, what Play wants for phones).
//
//   node werkzeug/screenshots.mjs                  # build, then all scenes in both languages
//   node werkzeug/screenshots.mjs --scene 04-history --lang en
//   node werkzeug/screenshots.mjs --no-build       # reuse dist/
//
// Output: store-listing/screenshots/<play tag>/NN-name.png
//
// Each scene seeds localStorage before the first paint (no click choreography for the data) and
// moves the page's clock to a staged late afternoon, so the day's entries and the calendar agree.
// The theme comes from the context's prefers-color-scheme, like on the phone.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { chromePath } from './chrome-path.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4321;
const BASE = `http://127.0.0.1:${PORT}/`;
const W = 1080, H = 1920, SCALE = 3;
const { LANG_LIST: LANGS } = await import(join(root, 'src/i18n/langs.ts'));
/** The first name shown in a language's shots (store-listing/<play>/extra.json). */
const nameFor = (code) => {
  const l = LANGS.find((x) => x.code === code);
  return JSON.parse(readFileSync(join(root, 'store-listing', l.play, 'extra.json'), 'utf8')).name;
};

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? null : process.argv[i + 1]; };
const onlyScenes = arg('scene') ? new Set(arg('scene').split(',')) : null;
const onlyLangs = arg('lang') ? new Set(arg('lang').split(',')) : null;

// --- data ------------------------------------------------------------------------------------
// Water content and default amount per drink, read from data.ts so the seeded entries match the app.
const src = readFileSync(join(root, 'src/data.ts'), 'utf8');
const DRINK = {};
for (const m of src.matchAll(/D\('([a-z0-9-]+)', '[a-z]+', '([^']+)', '[a-z]+', '#[0-9A-Fa-f]+', (-?\d+), (\d+)/g)) {
  DRINK[m[1]] = { name: m[2], pct: +m[3], ml: +m[4] };
}

/** Today at 17:40: a day mostly drunk, the evening still ahead. */
function stagedNow() { const d = new Date(); d.setHours(17, 40, 0, 0); return d.getTime(); }
const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

let seq = 0;
const entry = (dayMs, hour, min, d, ml) => {
  const t = new Date(dayMs); t.setHours(hour, min, 0, 0);
  const x = DRINK[d];
  if (!x) throw new Error(`unknown drink ${d}`);
  return { id: `shot${String(++seq).padStart(6, '0')}`, day: keyOf(t), d, n: x.name, t: t.getTime(), ml: ml ?? x.ml, pct: x.pct, r: 1 };
};

/** A typical day; `light` days miss the goal. */
function dayPlan(i, light) {
  const base = [[7, 10, 'kaffee-milch'], [8, 30, 'wasser', 500], [10, 15, 'tee-kraeuter', 300], [12, 40, 'sprudel', 500],
    [15, 5, 'latte', 300], [17, 20, 'wasser', 500], [19, 30, 'schorle-apfel', 400]];
  const extra = [[20, 45, 'tee-kraeuter', 250], [21, 30, 'wasser', 300]];
  const plan = light ? base.slice(0, 5) : [...base, ...extra];
  if (i % 7 === 5) plan.push([20, 10, 'bier', 500]);   // a Friday beer
  if (i % 5 === 2) plan[3] = [12, 40, 'cola', 330];
  return plan;
}

/** Five weeks of history (the last two days are full streak days) plus today until 17:40. */
// Only the cat everyone starts with: the other animals are rewards, and the screenshots must not spoil them.
function seed({ lang, today, goal = 2300 }) {
  seq = 0;
  const now = stagedNow();
  const entries = [];
  for (let back = 35; back >= 1; back--) {
    const dayMs = now - back * 864e5;
    const light = back > 14 && (back % 6 === 0 || back % 11 === 0);   // the last two weeks are a streak
    for (const [h, m, d, ml] of dayPlan(back, light)) entries.push(entry(dayMs, h, m, d, ml));
  }
  for (const [h, m, d, ml] of today) entries.push(entry(now, h, m, d, ml));
  const start = keyOf(new Date(now - 60 * 864e5));
  return {
    v: 2,
    profile: { name: nameFor(lang), sex: 'w', born: 1994, bornMonth: 5, height: 170, weight: 64, activity: 1 },
    goals: [{ from: start, ml: goal }],
    entries,
    animals: { unlocked: ['katze'], active: 'katze', granted: 1000 },   // granted: no gift waiting on the home screen
    settings: { lang, sound: false, lastBackup: now, dismissed: { tour: '1' }, profileChecked: now },
  };
}

const TODAY_PART = [[7, 5, 'kaffee-milch'], [8, 20, 'wasser', 500], [10, 30, 'tee-kraeuter', 300], [12, 45, 'sprudel', 330], [15, 10, 'latte', 300]];
const TODAY_DONE = [...TODAY_PART, [16, 15, 'wasser', 500], [17, 25, 'schorle-apfel', 400]];

// --- scenes ----------------------------------------------------------------------------------
const SCENES = [
  { file: '01-home', dark: false, data: (lang) => seed({ lang, today: TODAY_PART }) },
  { file: '02-goal', dark: true, data: (lang) => seed({ lang, today: TODAY_DONE }) },
  {
    file: '03-add', dark: false, data: (lang) => seed({ lang, today: TODAY_PART }),
    async after(page) { await page.locator('#quick .qd').nth(1).click(); await page.waitForSelector('.sheet'); },
  },
  {
    file: '04-history', dark: false, data: (lang) => seed({ lang, today: TODAY_PART }),
    async after(page) { await page.click('#nav-history'); await page.waitForSelector('.cal'); },
  },
  {
    file: '05-drinks', dark: true, data: (lang) => seed({ lang, today: TODAY_PART }),
    async after(page) { await page.click('#quick-more'); await page.waitForSelector('#cat-list'); },
  },
  {
    // the first start: the goal with its explanation (no profile yet, so onboarding runs)
    file: '06-goal-why', dark: false, wait: '.ob',
    data: (lang) => ({ ...seed({ lang, today: [] }), profile: null }),
    async after(page, lang) {
      const next = () => page.locator('.ob .foot .btn:not(.ghost)').click();
      await next();
      await page.fill('#ob-name', nameFor(lang));
      await next();
      await page.locator('.choice button').first().click();
      // on through the steps (their number depends on what the browser offers) to the goal and its why
      for (let i = 0; i < 12 && !(await page.locator('.explain').isVisible()); i++) { await next(); await page.waitForTimeout(150); }
      await page.waitForSelector('.explain');
    },
  },
];

// --- browser ---------------------------------------------------------------------------------
if (!process.argv.includes('--no-build')) execFileSync('npx', ['vite', 'build'], { cwd: root, stdio: 'inherit' });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill('SIGTERM'));
for (const deadline = Date.now() + 30000; ;) {
  try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ }
  if (Date.now() > deadline) throw new Error('vite preview did not start');
  await new Promise((r) => setTimeout(r, 300));
}

const browser = await chromium.launch({ executablePath: chromePath(chromium) });
let count = 0;
for (const lang of LANGS) {
  if (onlyLangs && !onlyLangs.has(lang.code)) continue;
  const out = join(root, 'store-listing/screenshots', lang.play);
  if (!onlyScenes) rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const scene of SCENES) {
    if (onlyScenes && !onlyScenes.has(scene.file)) continue;
    const context = await browser.newContext({
      viewport: { width: W / SCALE, height: H / SCALE }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true,
      locale: lang.tag, colorScheme: scene.dark ? 'dark' : 'light', serviceWorkers: 'block',
    });
    const page = await context.newPage();
    // the staged clock: only "now" moves, timers run normally
    await page.addInitScript((fakeNow) => {
      const Real = Date, delta = fakeNow - Real.now();
      window.Date = new Proxy(Real, {
        construct: (target, args) => (args.length === 0 ? new target(Real.now() + delta) : new target(...args)),
        get: (target, prop) => (prop === 'now' ? () => Real.now() + delta : Reflect.get(target, prop)),
      });
    }, stagedNow());
    await page.addInitScript((data) => localStorage.setItem('schlabber.v1', data), JSON.stringify(scene.data(lang.code)));
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.waitForSelector(scene.wait ?? '#quick');
    await page.waitForTimeout(1600);   // the animal fills up
    if (scene.after) { await scene.after(page, lang.code); await page.waitForTimeout(700); }
    await page.screenshot({ path: join(out, `${scene.file}.png`) });
    count++;
    await context.close();
  }
  console.log(`  ${lang.play} fertig`);
}
await browser.close();
console.log(`${count} Screenshots in store-listing/screenshots/.`);
process.exit(0);
