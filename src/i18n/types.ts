/** A plural: chosen by vars.n (zero is optional). */
export interface Plural {
  zero?: string;
  one: string;
  other: string;
}

/** One language: flat keys to a text or a plural. */
export type Catalogue = Record<string, string | Plural>;

export type Vars = Record<string, string | number | null | undefined>;

/** The text for a key from a catalogue (fallback catalogue second), with {name} replaced from vars. */
export function lookup(cat: Catalogue, fallback: Catalogue, key: string, vars: Vars = {}): string {
  let v = cat[key] ?? fallback[key];
  if (v == null) return key;
  if (typeof v === 'object') v = (vars.n === 0 && v.zero) || (vars.n === 1 ? v.one : v.other);
  return v.replace(/\{(\w+)\}/g, (m: string, k: string) => (vars[k] == null ? m : String(vars[k])));
}
