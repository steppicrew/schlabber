// Shared code for the reminder functions. Data minimisation:
// - the server never sees names, drinks or amounts; the phone writes the notification text itself
// - per phone it keeps only: push address (encrypted), time zone, reminder window, "goal reached today"
// - pushes are sent without payload, so nothing readable travels through Apple either.

const b64u = {
  enc: (buf) => Buffer.from(buf).toString('base64url'),
  dec: (s) => new Uint8Array(Buffer.from(s, 'base64url')),
};

/* ---------------------------------------------------------------- encryption at rest */
let aesKey;
async function key() {
  if (!aesKey) {
    const raw = b64u.dec(process.env.BLOB_KEY || '');
    if (raw.length !== 32) throw new Error('BLOB_KEY fehlt');
    aesKey = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }
  return aesKey;
}
export async function seal(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(obj)));
  return b64u.enc(iv) + '.' + b64u.enc(ct);
}
export async function open(text) {
  try {
    const [iv, ct] = String(text).split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u.dec(iv) }, await key(), b64u.dec(ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch {
    return null;
  }
}
/** Storage key: hash of the device id, so the store listing reveals nothing usable. */
export async function storeKey(id) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('schlabber-device:' + id));
  return 'd' + b64u.enc(h).slice(0, 32);
}

/* ---------------------------------------------------------------- validation */
// Only real push services: the server must never be tricked into calling arbitrary URLs.
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^[a-z0-9.-]+\.push\.apple\.com$/, /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9.-]+\.notify\.windows\.com$/];
export function validEndpoint(e) {
  if (typeof e !== 'string' || e.length > 1024) return false;
  try {
    const u = new URL(e);
    return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}
export function validTz(tz) {
  if (typeof tz !== 'string' || tz.length > 60 || !/^[A-Za-z_+\-/0-9]+$/.test(tz)) return false;
  try { new Intl.DateTimeFormat('de-DE', { timeZone: tz }); return true; } catch { return false; }
}
export const validDate = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d);

/** Local date (YYYY-MM-DD) and minutes since midnight in a time zone. */
export function localNow(tz, now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
}

/** Is a reminder due in the 15-minute slot that contains `minutes`? */
export function due(rec, minutes) {
  const slot = Math.floor(minutes / 15) * 15;
  const start = rec.from * 60, end = rec.to * 60;
  if (slot < start || slot > end) return false;
  return (slot - start) % rec.every === 0;
}

/* ---------------------------------------------------------------- web push (VAPID, no payload) */
let signKey;
async function vapidJwt(audience) {
  if (!signKey) {
    const jwk = JSON.parse(process.env.VAPID_PRIVATE_JWK || '{}');
    signKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }
  const enc = (o) => b64u.enc(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = enc({ typ: 'JWT', alg: 'ES256' }) + '.' +
    enc({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: process.env.URL || 'https://netlify.app' });   // Netlify sets URL to the site's address
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, new TextEncoder().encode(unsigned));
  return unsigned + '.' + b64u.enc(sig);
}

/** Sends an empty push. Returns { status, reason } of the push service (reason = its short error text). */
export async function sendPush(endpoint) {
  if (!validEndpoint(endpoint)) return { status: 400, reason: 'endpoint' };
  const jwt = await vapidJwt(new URL(endpoint).origin);
  const res = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    headers: { TTL: '1800', Urgency: 'normal', Authorization: `vapid t=${jwt}, k=${process.env.VAPID_PUBLIC_KEY}` },
  });
  const reason = res.status < 300 ? '' : (await res.text().catch(() => '')).replace(/[^\w .:,{}"-]/g, '').slice(0, 160);
  if (reason || res.status >= 300) console.log(`push ${new URL(endpoint).hostname} -> ${res.status} ${reason}`);
  return { status: res.status, reason };
}
