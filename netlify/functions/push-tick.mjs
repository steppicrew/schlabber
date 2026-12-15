// Every 15 minutes: send a (content-free) reminder push to every phone whose reminder time has come.
import { getStore } from '@netlify/blobs';
import { due, localNow, open, sendPush } from '../lib/push-core.mjs';

const FORGET_AFTER_DAYS = 60;   // phones that have not opened the app for 60 days are deleted

export default async () => {
  const store = getStore({ name: 'reminders', consistency: 'strong' });
  const { blobs } = await store.list();
  const now = new Date();
  let sent = 0;
  for (const { key } of blobs) {
    const rec = await open(await store.get(key));
    if (!rec) { await store.delete(key); continue; }
    if ((now - new Date(rec.seen)) / 864e5 > FORGET_AFTER_DAYS) { await store.delete(key); continue; }
    const { date, minutes } = localNow(rec.tz, now);
    if (rec.pause === date || !due(rec, minutes)) continue;
    try {
      const { status } = await sendPush(rec.endpoint);
      if (status === 404 || status === 410) await store.delete(key);   // subscription gone (app deleted / turned off)
      else if (status < 300) sent++;
    } catch { /* push service unreachable: try again next slot */ }
  }
  console.log(`reminders: ${blobs.length} phones, ${sent} sent`);
};

export const config = { schedule: '*/15 * * * *' };
