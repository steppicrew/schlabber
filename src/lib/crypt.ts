// Optional password protection for backups. The backup JSON is encrypted with AES-GCM (256 bit) under
// a key derived from the password with PBKDF2-SHA256; salt and IV are random per file. The result is
// again JSON, so it can be shared, mailed or pasted like a plain backup:
//   { "app": "schlabber", "enc": { "v": 1, "kdf": "PBKDF2-SHA256", "iter": …, "salt": …, "iv": …, "data": … } }
// (base64url). A forgotten password cannot be recovered: there is no other copy of the key.

const ITERATIONS = 600_000;   // OWASP's 2023 recommendation for PBKDF2-SHA256
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));   // in chunks: backups can be megabytes
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

interface Sealed { v: 1; kdf: 'PBKDF2-SHA256'; iter: number; salt: string; iv: string; data: string }

/** The backup text, sealed with the password (a JSON text again). */
export async function seal(text: string, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(password, salt, ITERATIONS);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)));
  const sealed: Sealed = { v: 1, kdf: 'PBKDF2-SHA256', iter: ITERATIONS, salt: b64(salt), iv: b64(iv), data: b64(data) };
  return JSON.stringify({ app: 'schlabber', enc: sealed });
}

/** True if the text is a password-protected backup. */
export function isSealed(text: string): boolean {
  try {
    const o = JSON.parse(text.trim()) as { app?: unknown; enc?: { v?: unknown } };
    return o.app === 'schlabber' && typeof o.enc === 'object' && o.enc !== null && o.enc.v === 1;
  } catch { return false; }
}

/** The plain backup text; throws 'password' for a wrong password (or a damaged file). */
export async function open(text: string, password: string): Promise<string> {
  const o = JSON.parse(text.trim()) as { enc: Sealed };
  const e = o.enc;
  if (e.kdf !== 'PBKDF2-SHA256' || !Number.isInteger(e.iter) || e.iter < 100_000 || e.iter > 10_000_000) throw new Error('format');
  const key = await keyFor(password, unb64(e.salt), e.iter);
  try {
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, key, unb64(e.data)));
  } catch { throw new Error('password'); }
}
