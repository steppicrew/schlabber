import { describe, expect, it } from 'vitest';
import { offerDismissed, offerDue } from './adx.ts';

describe('suggesting to connect a receiving app', () => {
  const kladde = [{ packageName: 'de.steppicrew.kladde' }];
  it('shows until dismissed, then again a month later', () => {
    expect(offerDue(undefined, kladde, '2026-12-16')).toBe(true);
    const d = offerDismissed(kladde, '2026-12-16');
    expect(d.length).toBeLessThanOrEqual(20);
    expect(offerDue(d, kladde, '2026-12-20')).toBe(false);
    expect(offerDue(d, kladde, '2027-01-15')).toBe(true);
  });
  it('comes back at once for another app', () => {
    const d = offerDismissed(kladde, '2026-12-16');
    expect(offerDue(d, [...kladde, { packageName: 'org.example.diary' }], '2026-12-17')).toBe(true);
  });
});

describe('apps never to suggest again', () => {
  it('drops them from the suggestions', async () => {
    const { unconnectedReceivers } = await import('./adx.ts');
    const store = { senders: [], targets: [], receivers: [
      { packageName: 'de.steppicrew.kladde', label: 'Kladde', supported: true },
      { packageName: 'org.example.diary', label: 'Diary', supported: true },
    ] };
    expect(unconnectedReceivers(store, []).map((r) => r.label)).toEqual(['Kladde', 'Diary']);
    expect(unconnectedReceivers(store, ['de.steppicrew.kladde']).map((r) => r.label)).toEqual(['Diary']);
    expect(unconnectedReceivers({ ...store, targets: [{ packageName: 'org.example.diary', label: 'Diary', state: 'CONNECTED', queued: 0 }] }, []).map((r) => r.label)).toEqual(['Kladde']);
  });
});
