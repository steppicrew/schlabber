// Checks the access code from the gate form and hands out the access cookie.
import { cookieFor, gatePage, normalizeCode, plain, setCookie, validCookie } from '../lib/tor.js';

const MAX_BODY = 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async (request) => {
  const url = new URL(request.url);
  if (request.method === 'GET' || request.method === 'HEAD') {
    return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'no-store' } });
  }
  if (request.method !== 'POST') return plain(405, 'Nicht erlaubt.', { Allow: 'POST' });

  // Only our own form may post here ("null" is what browsers send under strict referrer policies).
  const origin = request.headers.get('origin');
  if (origin && origin !== 'null' && origin !== url.origin) return plain(403, 'Ungültige Anfrage.');
  if (!(request.headers.get('content-type') || '').startsWith('application/x-www-form-urlencoded')) {
    return plain(415, 'Ungültige Anfrage.');
  }
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return plain(413, 'Zu groß.');
  const body = await request.text();
  if (body.length > MAX_BODY) return plain(413, 'Zu groß.');

  const code = normalizeCode(new URLSearchParams(body).get('code') || '');
  if (!code) return gatePage(400, 'Der Code besteht nur aus Buchstaben und Zahlen, z. B. ABCD-EFGH-JKMN.');

  const cookie = await cookieFor(code);
  if (!(await validCookie(cookie))) {
    await sleep(800);       // slows down guessing on top of the rate limit
    return gatePage(403, 'Dieser Code stimmt nicht. Prüfe ihn und versuche es noch einmal.');
  }
  return new Response(null, {
    status: 303,
    headers: { Location: '/', 'Set-Cookie': setCookie(cookie), 'Cache-Control': 'no-store' },
  });
};

export const config = {
  path: '/zugang',
  // Brute-force protection: at most 10 tries per minute and IP.
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
