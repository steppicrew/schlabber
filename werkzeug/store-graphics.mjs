#!/usr/bin/env node
// Play Store graphics: store-listing/graphics/icon-512.png (from werkzeug/icon-1024.png) and a
// feature graphic per language of src/i18n/langs.ts (1024x500), drawn as an HTML page with the app icon and rendered
// by Playwright's Chromium.
//
//   node werkzeug/store-graphics.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { chromePath } from './chrome-path.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'store-listing/graphics');
mkdirSync(out, { recursive: true });
execFileSync('magick', [join(root, 'werkzeug/icon-1024.png'), '-resize', '512x512', join(out, 'icon-512.png')]);

const icon = readFileSync(join(root, 'werkzeug/icon.svg'), 'utf8');
const { LANG_LIST } = await import(join(root, 'src/i18n/langs.ts'));
// the banner's slogan per language: store-listing/<play>/extra.json
const TEXT = Object.fromEntries(LANG_LIST.map((l) => {
  const x = JSON.parse(readFileSync(join(root, 'store-listing', l.play, 'extra.json'), 'utf8'));
  return [l.play, { tag: x.graphicTag, sub: x.graphicSub }];
}));
const page = (t) => `<!doctype html><meta charset="utf-8"><style>
  html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; }
  body { display: flex; align-items: center; gap: 56px; padding: 0 72px; box-sizing: border-box;
    background: linear-gradient(135deg, #DDF3FC 0%, #9EE1F8 55%, #47BCEC 100%);
    font-family: ui-rounded, "Nunito", "Varela Round", system-ui, "Noto Sans CJK JP", "Noto Sans CJK SC", sans-serif; color: #0B4A66; }
  .icon { flex: none; width: 300px; height: 300px; border-radius: 68px; overflow: hidden; box-shadow: 0 18px 50px rgba(11, 74, 102, .28); }
  .icon svg { width: 100%; height: 100%; display: block; }
  h1 { margin: 0 0 14px; font-size: 92px; font-weight: 900; letter-spacing: -2px; color: #0B6E99; }
  p { margin: 0; font-size: 36px; font-weight: 800; line-height: 1.2; }
  small { display: block; margin-top: 22px; font-size: 26px; font-weight: 700; color: #1B6F93; }
</style><div class="icon">${icon}</div><div><h1>Schlabber</h1><p>${t.tag}</p><small>${t.sub}</small></div>`;

const browser = await chromium.launch({ executablePath: chromePath(chromium) });
const ctx = await browser.newContext({ viewport: { width: 1024, height: 500 } });
for (const [lang, t] of Object.entries(TEXT)) {
  const p = await ctx.newPage();
  await p.setContent(page(t));
  await p.screenshot({ path: join(out, `feature-graphic-${lang}.png`) });
  await p.close();
}
await browser.close();
console.log('store-listing/graphics/ geschrieben');
