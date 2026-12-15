// Reminder sign-up for one phone. Sits behind the access gate (edge function), so only phones with the code reach it.
import { getStore } from '@netlify/blobs';
import { open, seal, sendPush, storeKey, validDate, validEndpoint, validTz } from '../lib/push-core.mjs';

const MAX_BODY = 4096;
const MAX_DEVICES = 10;
const EVERY = [60, 90, 120, 180];

const json = (status, obj) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

export default async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') return json(200, { key: process.env.VAPID_PUBLIC_KEY || null });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const origin = req.headers.get('origin');
  if (origin && origin !== url.origin) return json(403, { error: 'origin' });
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) return json(415, { error: 'type' });
  const text = await req.text();
  if (text.length > MAX_BODY) return json(413, { error: 'size' });

  let b;
  try { b = JSON.parse(text, (k, v) => (k === '__proto__' || k === 'constructor' ? undefined : v)); } catch { return json(400, { error: 'json' }); }
  if (!b || typeof b !== 'object' || typeof b.id !== 'string' || !/^[0-9a-f]{32}$/.test(b.id)) return json(400, { error: 'id' });

  const store = getStore({ name: 'reminders', consistency: 'strong' });
  const k = await storeKey(b.id);

  if (b.action === 'delete') {
    await store.delete(k);
    return json(200, { ok: true });
  }
  if (b.action === 'test') {
    const rec = await open(await store.get(k));
    if (!rec) return json(404, { error: 'unknown' });
    const { status, reason } = await sendPush(rec.endpoint);
    if (status === 404 || status === 410) await store.delete(k);
    return json(status < 300 ? 200 : 502, { ok: status < 300, status, reason, error: status < 300 ? undefined : 'push' });
  }
  if (b.action !== 'save') return json(400, { error: 'action' });

  const from = Number(b.from), to = Number(b.to), every = Number(b.every);
  if (!validEndpoint(b.endpoint)) {
    console.log('rejected endpoint host:', (() => { try { return new URL(b.endpoint).hostname; } catch { return '?'; } })());
    return json(400, { error: 'endpoint' });
  }
  if (!validTz(b.tz)) return json(400, { error: 'tz' });
  if (!Number.isInteger(from) || from < 5 || from > 14 || !Number.isInteger(to) || to < 15 || to > 23 || !EVERY.includes(every)) {
    return json(400, { error: 'time' });
  }
  if (b.pause != null && !validDate(b.pause)) return json(400, { error: 'pause' });

  const existing = await store.get(k);
  if (!existing) {
    const { blobs } = await store.list();
    if (blobs.length >= MAX_DEVICES) return json(429, { error: 'full' });
  }
  const today = new Date().toISOString().slice(0, 10);
  await store.set(k, await seal({ endpoint: b.endpoint, tz: b.tz, from, to, every, pause: b.pause || null, seen: today }));
  return json(200, { ok: true });
};

export const config = { path: '/api/push' };
