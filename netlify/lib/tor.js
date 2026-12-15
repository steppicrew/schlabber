// Shared parts of the private access gate. The hashes must match werkzeug/zugang.py.
import { STORED } from './token.js';

export const COOKIE = 'schlabber_zugang';
const MAX_AGE = 60 * 60 * 24 * 400;       // 400 days, renewed whenever the app talks to the server

async function sha(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameText(a, b) {
  // constant time for equal lengths, so response timing reveals nothing about the hash
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Normalized code, or null when the input cannot be a code at all. */
export function normalizeCode(raw) {
  if (typeof raw !== 'string' || raw.length > 64) return null;
  const c = raw.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z0-9]{8,32}$/.test(c) ? c : null;
}

export const cookieFor = (code) => sha('schlabber-cookie:' + code);

export async function validCookie(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) return false;
  return sameText(await sha('schlabber-gate:' + value), STORED);
}

export const setCookie = (value) =>
  `${COOKIE}=${value}; Max-Age=${MAX_AGE}; Path=/; Secure; HttpOnly; SameSite=Lax`;

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

export function plain(status, text, extra = {}) {
  return new Response(text, { status, headers: { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', ...extra } });
}

/** The only page strangers ever see: no app content, no scripts. */
export function gatePage(status, error = '') {
  const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="#F6FAFD">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Schlabber">
<title>Schlabber · privat</title>
<style>
:root{--bg:#F6FAFD;--card:#fff;--ink:#1B2733;--muted:#7C8995;--accent:#14A3DB;--bad:#E5484D;--line:#E3EBF1}
@media (prefers-color-scheme:dark){:root{--bg:#0E1620;--card:#17222E;--ink:#EAF1F7;--muted:#8F9DAA;--accent:#2DB6EA;--bad:#ff8a80;--line:#263442}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);
font:17px/1.5 ui-rounded,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:16px}
main{width:100%;max-width:380px;background:var(--card);border:1px solid var(--line);border-radius:24px;padding:26px}
h1{margin:0 0 8px;font-size:26px}p{margin:0 0 16px;color:var(--muted)}label{display:block;font-weight:700;margin-bottom:6px}
input{width:100%;font:700 20px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.08em;padding:12px;border:2px solid var(--line);
border-radius:14px;background:transparent;color:var(--ink);text-transform:uppercase}input:focus{outline:none;border-color:var(--accent)}
button{margin-top:12px;width:100%;font-family:inherit;font-weight:800;font-size:17px;padding:15px;border:0;border-radius:16px;background:var(--accent);color:#fff}
.err{color:var(--bad);font-weight:700}.paw{font-size:40px;margin-bottom:6px}
</style></head><body><main>
<div class="paw" aria-hidden="true">🐾</div>
<h1>Schlabber</h1>
<p>Diese App ist privat. Gib den Zugangscode ein, den du bekommen hast. Auf diesem Gerät musst du das nur einmal machen.</p>
${error ? `<p class="err" role="alert">${error}</p>` : ''}
<form method="post" action="/zugang">
<label for="code">Zugangscode</label>
<input id="code" name="code" required maxlength="40" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX" autofocus>
<button type="submit">Öffnen</button>
</form>
</main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      ...BASE_HEADERS,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
