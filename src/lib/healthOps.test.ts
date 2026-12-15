import { describe, expect, it } from 'vitest';
import { dropDone, healthOp, mergeOps, nextBatch, parseQueue, type HealthOp, type HealthQueue } from './healthOps.ts';

const e = (id: string, r: number, water: number, t = 1000): { id: string; r: number; t: number; water: number } => ({ id, r, t, water });

describe('health operations', () => {
  it('writes the effective water of an entry, keyed by id and revision', () => {
    expect(healthOp('upsert', e('a', 3, 250, 42))).toEqual({ op: 'upsert', id: 'a', rev: 3, at: 42, ml: 250 });
    expect(healthOp('delete', e('a', 4, 250))).toEqual({ op: 'delete', id: 'a', rev: 4 });
  });

  it('turns an entry without effective water into a delete, in case an earlier version was written', () => {
    expect(healthOp('upsert', e('schnaps', 2, -20))).toEqual({ op: 'delete', id: 'schnaps', rev: 2 });
    expect(healthOp('upsert', e('x', 1, 0))).toEqual({ op: 'delete', id: 'x', rev: 1 });
  });

  it('keeps the newest revision per entry; an upsert and its later delete leave the delete', () => {
    let q: HealthQueue = {};
    q = mergeOps(q, [healthOp('upsert', e('a', 1, 200)), healthOp('upsert', e('b', 1, 300))]);
    q = mergeOps(q, [healthOp('upsert', e('a', 2, 250)), healthOp('delete', e('a', 3, 250))]);
    expect(q.a).toEqual({ op: 'delete', id: 'a', rev: 3 });
    q = mergeOps(q, [healthOp('upsert', e('a', 2, 250))]);           // an older one arriving late changes nothing
    expect(q.a!.op).toBe('delete');
    q = mergeOps(q, [healthOp('upsert', e('a', 3, 250))]);           // same revision: the delete wins
    expect(q.a!.op).toBe('delete');
    q = mergeOps(q, [healthOp('upsert', e('a', 4, 250))]);           // restored (undo): newer, so written again
    expect(q.a).toMatchObject({ op: 'upsert', rev: 4 });
    expect(Object.keys(q).sort()).toEqual(['a', 'b']);
  });

  it('drops only what was written unchanged', () => {
    const sent: HealthOp[] = [healthOp('upsert', e('a', 1, 200)), healthOp('upsert', e('b', 1, 300))];
    let q = mergeOps({}, sent);
    q = mergeOps(q, [healthOp('upsert', e('b', 2, 350))]);           // changed while the batch was on its way
    q = dropDone(q, sent);
    expect(Object.keys(q)).toEqual(['b']);
    expect(q.b!.rev).toBe(2);
  });

  it('cuts a backfill into batches, oldest first, until nothing is left', () => {
    let q = mergeOps({}, Array.from({ length: 1201 }, (_, i) => healthOp('upsert', e(`id${i}`, 1, 100, 5000 - i))));
    q = mergeOps(q, [healthOp('delete', e('gone', 2, 0))]);
    const sizes: number[] = [];
    let first: HealthOp | undefined;
    for (;;) {
      const b = nextBatch(q, 500);
      if (!b.ops.length) break;
      first ??= b.ops[0];
      sizes.push(b.ops.length);
      expect(b.records.length + b.delete.length).toBe(b.ops.length);
      q = dropDone(q, b.ops);
    }
    expect(sizes).toEqual([500, 500, 202]);
    expect(first).toEqual({ op: 'delete', id: 'gone', rev: 2 });     // deletes have no time: they go first
    expect(q).toEqual({});
  });

  it('reads back a stored queue and drops anything malformed', () => {
    const q = mergeOps({}, [healthOp('upsert', e('a', 1, 200)), healthOp('delete', e('b', 2, 0))]);
    expect(parseQueue(JSON.stringify(q))).toEqual(q);
    expect(parseQueue('{"x":{"op":"upsert","id":"y","rev":1,"at":1,"ml":5},"z":{"op":"upsert","id":"z","rev":1,"at":1,"ml":0}}')).toEqual({});
    expect(parseQueue('nope')).toEqual({});
    expect(parseQueue(null)).toEqual({});
    expect(parseQueue('[1]')).toEqual({});
  });
});
