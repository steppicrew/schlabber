import { beforeEach, describe, expect, it } from 'vitest';
import * as st from './store.ts';

const KEY = 'schlabber.v1';

/** Data as the plain-JS app wrote it (data version 1: before the water-based values). */
const legacy = {
  v: 1,
  profile: { name: 'Mia', sex: 'w', age: 31, height: 168, weight: 60, activity: 1 },
  goals: [{ from: '2026-11-01', ml: 2100 }],
  entries: [
    { id: 'aaaaaa01', day: '2026-11-02', d: 'kaffee-schwarz', n: 'Schwarzer Kaffee', t: new Date(2026, 10, 2, 9).getTime(), ml: 200, pct: 80, r: 1 },
    { id: 'aaaaaa02', day: '2026-11-02', d: 'wasser', n: 'Wasser', t: new Date(2026, 10, 2, 10).getTime(), ml: 250, pct: 100 },
    { id: 'aaaaaa03', day: '2026-11-02', d: 'unknown!', n: 'X', t: 1, ml: 1, pct: 1 },   // invalid drink id: dropped
  ],
  drinks: { quick: ['wasser', 'nope'], edits: { bier: { ml: 330 } }, custom: [], last: { wasser: { ml: 300 } } },
  animals: { unlocked: ['katze', 'hase', 'einhorn-gibts-nicht'], active: 'hase', granted: 1 },
  settings: { dayStart: 2, sound: false, lang: 'en', lastBackup: 0, dismissed: { backup: '2026-11' }, push: { on: true, id: 'x' } },
  __proto__: { polluted: true },
};

beforeEach(() => {
  localStorage.clear();
  st.load();
  st.recordChanges('test');
  st.takeChanges('test');
});

describe('persistence', () => {
  it('loads data saved by the old app and migrates old default values', () => {
    localStorage.setItem(KEY, JSON.stringify(legacy));
    const s = st.load();
    expect(s.v).toBe(2);
    expect(s.entries.map((e) => e.id)).toEqual(['aaaaaa01', 'aaaaaa02']);
    expect(s.entries[0]!.pct).toBe(99);          // coffee: old default 80 → water-based 99
    expect(s.entries[1]!.r).toBe(1);             // missing rev defaults to 1
    expect(s.drinks.quick).toEqual(['wasser']);
    expect(s.drinks.edits).toEqual({ bier: { ml: 330 } });
    expect(s.drinks.last.wasser).toEqual({ ml: 300, opt: undefined });
    expect(s.animals).toEqual({ unlocked: ['katze', 'hase'], active: 'hase', granted: 1 });
    expect(s.settings.dayStart).toBe(2);
    expect(s.settings.lang).toBe('en');
    expect(s.settings.push.on).toBe(false);     // no valid device id
    // the migration is written back in the same format
    expect(JSON.parse(localStorage.getItem(KEY)!).v).toBe(2);
  });

  it('keeps unknown junk and prototype keys out', () => {
    localStorage.setItem(KEY, '{"v":2,"__proto__":{"x":1},"profile":{"name":"\\u0000Bo","constructor":1}}');
    const s = st.load();
    expect(s.profile?.name).toBe('Bo');
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('starts fresh on broken data', () => {
    localStorage.setItem(KEY, '{nope');
    expect(st.load().profile).toBeNull();
  });

  it('saves every change and bumps rev', () => {
    const rev = st.useData.getState().rev;
    st.setProfile({ name: 'Ada', sex: 'm', age: 40, height: 180, weight: 80, activity: 2 }, 2500);
    expect(st.useData.getState().rev).toBeGreaterThan(rev);
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.profile.name).toBe('Ada');
    expect(saved.goals).toEqual([{ from: st.today(), ml: 2500 }]);
  });
});

describe('backup', () => {
  it('round-trips through export and import without the reminder sign-up', () => {
    st.addEntry({ d: 'wasser', ml: 250, day: st.today(), t: Date.now() });
    const text = st.exportBackup();
    const obj = JSON.parse(text);
    expect(obj.app).toBe('schlabber');
    expect(obj.data.settings.push).toBeUndefined();
    localStorage.clear();
    st.load();
    expect(st.importBackup(text).added).toBe(1);
    expect(st.importBackup(text).added).toBe(0);   // merging twice adds nothing
  });

  it('imports an old backup and migrates it', () => {
    const n = st.importBackup(JSON.stringify({ app: 'schlabber', v: 1, data: legacy })).added;
    expect(n).toBe(2);
    expect(st.state().entries.find((e) => e.id === 'aaaaaa01')!.pct).toBe(99);
    expect(st.state().profile?.name).toBe('Mia');
  });

  it('brings profile, favourites and settings to a new phone, and what was switched on', () => {
    st.setProfile({ name: 'Ole', sex: 'm', born: 1980, bornMonth: 3, height: 185, weight: 90, activity: 2 }, null);
    st.addEntry({ d: 'bier', ml: 500, day: st.today(), t: Date.now() });
    st.setSetting('dayStart', 3);
    st.toggleQuick('cola');
    st.neverOffer('org.example.diary');
    const text = st.exportBackup({ reminders: { from: 8, to: 20, every: 90 }, health: true, send: ['de.steppicrew.kladde'] });
    localStorage.clear();
    st.load();
    st.setProfile({ name: 'Neu', sex: 'w', born: 2000, bornMonth: 0, height: 160, weight: 55, activity: 1 }, null);   // the onboarding
    const r = st.importBackup(text);
    expect(r.whole).toBe(true);
    expect(r.phone).toEqual({ reminders: { from: 8, to: 20, every: 90 }, health: true, send: ['de.steppicrew.kladde'] });
    const s = st.state();
    expect(s.profile?.name).toBe('Ole');
    expect(s.settings.dayStart).toBe(3);
    expect(s.drinks.quick).toContain('cola');
    expect(s.settings.adxNever).toEqual(['org.example.diary']);
    expect(s.settings.push).toMatchObject({ on: false, from: 8, to: 20, every: 90 });   // ready, but asked again
  });

  it('only merges entries into a phone that already has some', () => {
    st.setProfile({ name: 'Ole', sex: 'm', born: 1980, bornMonth: 3, height: 185, weight: 90, activity: 2 }, null);
    st.addEntry({ d: 'bier', ml: 500, day: st.today(), t: Date.now() });
    const text = st.exportBackup();
    localStorage.clear();
    st.load();
    st.setProfile({ name: 'Hier', sex: 'w', born: 2000, bornMonth: 0, height: 160, weight: 55, activity: 1 }, null);
    st.addEntry({ d: 'wasser', ml: 250, day: st.today(), t: Date.now() });
    st.setSetting('dayStart', 1);
    const r = st.importBackup(text);
    expect(r).toMatchObject({ added: 1, whole: false, phone: null });
    expect(st.state().profile?.name).toBe('Hier');
    expect(st.state().settings.dayStart).toBe(1);
  });

  it('rejects what is not a Schlabber backup', () => {
    expect(() => st.importBackup('{"app":"other","data":{}}')).toThrow();
    expect(() => st.importBackup('nope')).toThrow();
    expect(() => st.importBackup('x'.repeat(st.MAX_IMPORT + 1))).toThrow();
  });
});

describe('entries', () => {
  it('remembers the last choice per drink and lists recent drinks', () => {
    const now = Date.now();
    st.addEntry({ d: 'latte', ml: 400, day: st.today(), t: now - 2000, opt: 'hafer' });
    st.addEntry({ d: 'wasser', ml: 300, day: st.today(), t: now - 1000, opt: 'hafer' });
    expect(st.lastChoice('latte')).toMatchObject({ ml: 400, opt: 'hafer' });
    expect(st.lastChoice('wasser')).toMatchObject({ ml: 300, opt: undefined });   // no milk for water
    expect(st.recentDrinks(5).map((d) => d.id)).toEqual(['wasser', 'latte']);
  });
  it('lists drinks by when they were added, not by when they were drunk', () => {
    const now = Date.now();
    st.addEntry({ d: 'wasser', ml: 300, day: st.today(), t: now - 1000 });
    st.addEntry({ d: 'bier', ml: 500, day: st.addDays(st.today(), -1), t: now - 864e5 });   // added later, for yesterday
    expect(st.recentDrinks(2).map((d) => d.id)).toEqual(['bier', 'wasser']);
    const old = st.state().entries.find((e) => e.d === 'wasser')!;
    st.updateEntry(old.id, { ml: 250 });   // editing an old entry does not move it forward
    expect(st.recentDrinks(2).map((d) => d.id)).toEqual(['bier', 'wasser']);
  });

  it('counts hydration per day with the goal', () => {
    const td = st.today();
    st.setGoal(1000);
    st.addEntry({ d: 'wasser', ml: 600, day: td, t: Date.now() });
    expect(st.reached(td)).toBe(false);
    st.addEntry({ d: 'wasser', ml: 400, day: td, t: Date.now() });
    expect(st.totalOn(td)).toBe(1000);
    expect(st.reached(td)).toBe(true);
    expect(st.currentStreak()).toBe(1);
  });

  it('records every change with a rising revision, delete and undo included', () => {
    const e = st.addEntry({ d: 'wasser', ml: 250, day: st.today(), t: Date.now() });
    st.updateEntry(e.id, { ml: 300 });
    const removed = st.removeEntry(e.id)!;
    st.restoreEntry(removed);
    expect(st.takeChanges('test').map((c) => [c.op, c.e.r])).toEqual([['upsert', 1], ['upsert', 2], ['delete', 3], ['upsert', 4]]);
  });

  it('gives every consumer every change, however often another one takes', () => {
    st.recordChanges('other');
    st.takeChanges('other');
    const e = st.addEntry({ d: 'wasser', ml: 250, day: st.today(), t: Date.now() });
    expect(st.takeChanges('test').map((c) => c.e.id)).toEqual([e.id]);
    st.removeEntry(e.id);
    expect(st.takeChanges('test').map((c) => c.op)).toEqual(['delete']);
    expect(st.takeChanges('other').map((c) => c.op)).toEqual(['upsert', 'delete']);
    expect(st.takeChanges('nobody')).toEqual([]);
  });

  it('earns a reward for every seven days in a row', () => {
    st.setGoal(500);
    for (let i = 0; i < 7; i++) {
      const day = st.addDays(st.today(), -i);
      st.addEntry({ d: 'wasser', ml: 500, day, t: st.parseKey(day).getTime() });
    }
    expect(st.history().longest).toBe(7);
    expect(st.pendingRewards()).toBe(1);
    const res = st.claimRandomReward();
    expect(res.ok && res.id).toBeTruthy();
    expect(st.pendingRewards()).toBe(0);
  });
});

describe('drinks from other apps (ADX)', () => {
  const op = (o: Partial<st.AdxOp>): st.AdxOp => ({ seq: 1, sender: 'de.beer', stream: 'drinks.beer', id: 'b1', rev: 1, op: 'upsert', at: Date.now(), ...o });

  it('turns upserts into entries, updates them and deletes them', () => {
    expect(st.applyAdx([op({ sub: 'pils', value: 2 })], () => ({ d: 'bier', ml: 500 }))).toBe(1);
    let e = st.state().entries[0]!;
    expect(e).toMatchObject({ d: 'bier', ml: 1000, src: { a: 'de.beer', s: 'drinks.beer', i: 'b1', u: 'pils', v: 2 } });
    expect(st.useData.getState().fx).toBe('quiet');
    st.applyAdx([op({ sub: 'pils', value: 1, rev: 2 })], () => ({ d: 'bier', ml: 500 }));
    e = st.state().entries[0]!;
    expect(e.ml).toBe(500);
    expect(e.r).toBe(2);
    st.applyAdx([op({ op: 'delete', rev: 3 })], () => ({ d: 'bier', ml: 500 }));
    expect(st.state().entries).toHaveLength(0);
  });

  it('takes a total amount or the volume attr over the per-unit amount', () => {
    st.applyAdx([op({ id: 'q', value: 330 })], () => ({ d: 'bier', ml: 500, total: 330 }));
    st.applyAdx([op({ id: 'v', value: 1, attrs: { 'intake.volume_ml': 400 } })], () => ({ d: 'bier', ml: 500 }));
    expect(st.state().entries.map((e) => e.ml).sort()).toEqual([330, 400]);
  });

  it('never brings back an entry deleted here, unless it is restored', () => {
    st.applyAdx([op({})], () => ({ d: 'bier', ml: 500 }));
    const removed = st.removeEntry(st.state().entries[0]!.id)!;
    expect(st.state().adx.gone).toEqual(['de.beer|drinks.beer|b1']);
    st.applyAdx([op({ rev: 5 })], () => ({ d: 'bier', ml: 500 }));
    expect(st.state().entries).toHaveLength(0);
    st.restoreEntry(removed);
    expect(st.state().adx.gone).toEqual([]);
    expect(st.state().entries).toHaveLength(1);
  });

  it('remaps received entries when the user picks another drink', () => {
    st.applyAdx([op({ sub: 'pils' })], () => ({ d: 'bier', ml: 500 }));
    st.setAdxMap('de.beer', 'drinks.beer', 'pils', { d: 'radler', ml: 330 });
    expect(st.state().entries[0]).toMatchObject({ d: 'radler', ml: 330 });
    expect(st.adxMap('de.beer', 'drinks.beer', 'pils')).toEqual({ d: 'radler', ml: 330 });
  });
});

describe('goal', () => {
  it('recommends a goal from the profile', () => {
    expect(st.calcGoal({ sex: 'm', born: 1996, bornMonth: 1, height: 180, weight: 80, activity: 1 }, '2026-06-01')).toBe(2500);
    expect(st.calcGoal({ sex: 'w', born: 2006, bornMonth: 0, height: 150, weight: 40, activity: 0 }, '2026-06-01')).toBe(1500);
  });

  it('counts the age from the year and month of birth, mid-year without a month', () => {
    expect(st.ageOn({ born: 1996, bornMonth: 3 }, '2026-02-28')).toBe(29);
    expect(st.ageOn({ born: 1996, bornMonth: 3 }, '2026-03-01')).toBe(30);
    expect(st.ageOn({ born: 1996, bornMonth: 0 }, '2026-06-30')).toBe(29);
    expect(st.ageOn({ born: 1996, bornMonth: 0 }, '2026-07-01')).toBe(30);
  });

  it('estimates the year of birth of an old profile with only an age', () => {
    const year = new Date().getFullYear();
    const d = st.sanitize({ profile: { name: 'A', sex: 'w', age: 34, height: 168, weight: 62, activity: 1 } });
    expect(d.profile).toMatchObject({ born: year - 34, bornMonth: 0 });
    expect(d.profile!.age).toBe(st.ageOn(d.profile!, st.keyOf(new Date())));
  });

  it('keeps age next to the year of birth, so older versions can still read a backup', () => {
    const d = st.sanitize({ profile: { name: 'A', sex: 'm', born: 1990, bornMonth: 5, height: 180, weight: 80, activity: 0 } });
    expect(d.profile).toMatchObject({ born: 1990, bornMonth: 5 });
    expect(typeof d.profile!.age).toBe('number');
  });
});

describe('goal follows the age', () => {
  const td = (): string => st.today();
  const yearsAgo = (n: number): number => new Date().getFullYear() - n;
  const seed = (born: number, bornMonth: number, goals: { from: string; ml: number }[]): void => {
    localStorage.setItem('schlabber.v1', JSON.stringify({ v: 2, profile: { name: 'A', sex: 'm', born, bornMonth, height: 180, weight: 80, activity: 1 }, goals, entries: [] }));
    st.load();
  };

  it('starts a new goal on the day the age crosses 30, keeping past days', () => {
    // born this month 30 years ago: 29 a month ago, 30 today
    const m = new Date().getMonth() + 1;
    const born = yearsAgo(30);
    const before = st.addDays(td(), -40);
    const p = { sex: 'm' as const, born, bornMonth: m, height: 180, weight: 80, activity: 1 };
    const old = st.calcGoal(p, before);
    seed(born, m, [{ from: before, ml: old }]);
    st.followAge();
    expect(st.goalOn(before)).toBe(old);
    expect(st.goalOn(td())).toBe(st.calcGoal(p, td()));
    expect(st.goalOn(td())).toBeLessThan(old);
  });

  it('leaves a goal the user chose themselves alone', () => {
    const m = new Date().getMonth() + 1;
    const before = st.addDays(td(), -40);
    seed(yearsAgo(30), m, [{ from: before, ml: 3100 }]);
    st.followAge();
    expect(st.goalOn(td())).toBe(3100);
  });
});

describe('yearly profile check', () => {
  const profile = { name: 'A', sex: 'm', born: 1990, height: 180, weight: 80, activity: 1 };
  const day = (ms: number): string => st.keyOf(new Date(ms));
  const seed = (extra: object): void => {
    localStorage.setItem('schlabber.v1', JSON.stringify({ v: 2, profile, goals: [], entries: [], ...extra }));
    st.load();
  };

  it('counts older data as checked when its first drink was entered', () => {
    const t = Date.now() - 400 * 864e5;
    seed({ entries: [{ id: 'aaaaaa1', day: day(t), d: 'wasser', t, ml: 300 }] });
    expect(st.state().settings.profileChecked).toBe(t);
    expect(st.profileCheckDue()).toBe(true);
  });

  it('asks again a year after saving or confirming', () => {
    seed({ settings: { profileChecked: Date.now() - 100 * 864e5 } });
    expect(st.profileCheckDue()).toBe(false);
    seed({ settings: { profileChecked: Date.now() - 366 * 864e5 } });
    expect(st.profileCheckDue()).toBe(true);
    st.confirmProfile();
    expect(st.profileCheckDue()).toBe(false);
    seed({ settings: { profileChecked: Date.now() - 366 * 864e5 } });
    st.setProfile({ ...st.state().profile!, weight: 75 }, null);
    expect(st.profileCheckDue()).toBe(false);
  });
});

describe('apps never to suggest', () => {
  it('remembers them once each and keeps them across loads, dropping junk', () => {
    localStorage.setItem('schlabber.v1', JSON.stringify({ v: 2, profile: null, goals: [], entries: [], settings: { adxNever: ['de.steppicrew.kladde', 'no package', 42] } }));
    st.load();
    expect(st.state().settings.adxNever).toEqual(['de.steppicrew.kladde']);
    st.neverOffer('org.example.diary');
    st.neverOffer('org.example.diary');
    st.load();
    expect(st.state().settings.adxNever).toEqual(['de.steppicrew.kladde', 'org.example.diary']);
  });
});
