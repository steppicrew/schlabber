// Playwright's own Chromium, else the newest one in its cache (another project may have fetched a
// different build than this Playwright version expects).
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** undefined = Playwright's default works; else the path of a cached Chromium. */
export function chromePath(chromium) {
  if (existsSync(chromium.executablePath())) return undefined;
  const cache = join(homedir(), '.cache/ms-playwright');
  const dirs = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]) : [];
  for (const d of dirs) {
    const p = join(cache, d, 'chrome-linux64/chrome');
    if (existsSync(p)) return p;
  }
  throw new Error('Kein Chromium gefunden: npx playwright install chromium');
}
