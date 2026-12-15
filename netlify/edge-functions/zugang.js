// Private access gate in front of every file of Schlabber.
import { COOKIE, gatePage, plain, setCookie, validCookie } from '../lib/tor.js';

export default async (request, context) => {
  const url = new URL(request.url);
  const value = context.cookies.get(COOKIE);
  const ok = await validCookie(value);
  // Only the reminder sign-up accepts POST, and only with a valid access cookie.
  const postOk = ok && request.method === 'POST' && url.pathname === '/api/push';
  if (request.method !== 'GET' && request.method !== 'HEAD' && !postOk) {
    return plain(405, 'Nicht erlaubt.', { Allow: 'GET, HEAD' });
  }

  // sw.js stays reachable so an installed app can always check for updates (it holds no data).
  if (!ok && url.pathname !== '/sw.js') {
    const wantsPage = (request.headers.get('accept') || '').includes('text/html');
    return wantsPage ? gatePage(403) : plain(403, 'Kein Zugang.');
  }

  const res = await context.next();
  if (!ok) return res;
  // Renew the cookie whenever the app talks to the server, so it never runs out while in use.
  const out = new Response(res.body, res);
  out.headers.append('Set-Cookie', setCookie(value));
  return out;
};

export const config = {
  path: '/*',
  // Icons stay public: iOS fetches the home-screen icon without the cookie (else it shows an "S").
  excludedPath: ['/zugang', '/robots.txt', '/apple-touch-icon.png', '/icons/*'],
  // An app start is about 15 requests; this only stops floods.
  rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
