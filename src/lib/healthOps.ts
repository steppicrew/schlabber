// Pure part of writing to Health Connect (src/health.ts does the I/O): which entry change becomes
// which Health Connect operation, how pending operations merge, and how they are cut into batches.
// One HydrationRecord per entry: clientRecordId = entry id, clientRecordVersion = entry revision, so
// Health Connect itself replaces older versions and ignores repeats; everything here may run twice.

export interface HealthUpsert { op: 'upsert'; id: string; rev: number; at: number; ml: number }
export interface HealthDelete { op: 'delete'; id: string; rev: number }
export type HealthOp = HealthUpsert | HealthDelete;

/** What the health sync needs of an entry: id, revision, time and its effective water in ml. */
export interface EntryFacts { id: string; r: number; t: number; water: number }

/**
 * One entry change as a Health Connect operation. Only the effective water is written; an entry
 * with none (≤ 0, e.g. strong spirits) is not a record, so it is deleted in case an earlier version was.
 */
export function healthOp(op: 'upsert' | 'delete', e: EntryFacts): HealthOp {
  if (op === 'delete' || e.water <= 0) return { op: 'delete', id: e.id, rev: e.r };
  return { op: 'upsert', id: e.id, rev: e.r, at: e.t, ml: e.water };
}

/** Pending operations by entry id: the newest revision wins, so an upsert followed by its delete leaves the delete. */
export type HealthQueue = Record<string, HealthOp>;

export function mergeOps(queue: HealthQueue, ops: HealthOp[]): HealthQueue {
  const out: HealthQueue = { ...queue };
  for (const op of ops) {
    const cur = out[op.id];
    // Same revision: a delete beats an upsert (backfill sends the live version, a delete came after it).
    if (!cur || op.rev > cur.rev || (op.rev === cur.rev && op.op === 'delete')) out[op.id] = op;
  }
  return out;
}

/** Removes what was written, unless it changed meanwhile (a newer operation stays pending). */
export function dropDone(queue: HealthQueue, done: HealthOp[]): HealthQueue {
  const out: HealthQueue = { ...queue };
  for (const op of done) {
    const cur = out[op.id];
    if (cur && cur.rev === op.rev && cur.op === op.op) delete out[op.id];
  }
  return out;
}

/** The next batch in time order: at most `size` operations, as the plugin's {records, delete}. */
export function nextBatch(queue: HealthQueue, size: number): { ops: HealthOp[]; records: Omit<HealthUpsert, 'op'>[]; delete: string[] } {
  const ops = Object.values(queue)
    .sort((a, b) => (a.op === 'upsert' ? a.at : 0) - (b.op === 'upsert' ? b.at : 0) || (a.id < b.id ? -1 : 1))
    .slice(0, size);
  return {
    ops,
    records: ops.filter((o): o is HealthUpsert => o.op === 'upsert').map(({ id, rev, at, ml }) => ({ id, rev, at, ml })),
    delete: ops.filter((o) => o.op === 'delete').map((o) => o.id),
  };
}

/** Parses a stored queue; anything malformed is dropped. */
export function parseQueue(raw: string | null): HealthQueue {
  if (!raw) return {};
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return {}; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out: HealthQueue = {};
  for (const [id, v] of Object.entries(data as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    if (o.id !== id || typeof o.rev !== 'number') continue;
    if (o.op === 'delete') out[id] = { op: 'delete', id, rev: o.rev };
    else if (o.op === 'upsert' && typeof o.at === 'number' && typeof o.ml === 'number' && o.ml > 0) {
      out[id] = { op: 'upsert', id, rev: o.rev, at: o.at, ml: o.ml };
    }
  }
  return out;
}
