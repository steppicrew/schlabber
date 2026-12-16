/** A plural, chosen by vars.n with the language's plural rules (Intl.PluralRules): one and other always,
 *  two/few/many where the language has them (e.g. Polish, Czech, Russian), zero optionally for n = 0. */
export interface Plural {
  zero?: string;
  one: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

/** One language: flat keys to a text or a plural. */
export type Catalogue = Record<string, string | Plural>;

export type Vars = Record<string, string | number | null | undefined>;

const rules = new Map<string, Intl.PluralRules>();
const category = (tag: string, n: number): Intl.LDMLPluralRule => {
  let r = rules.get(tag);
  if (!r) { r = new Intl.PluralRules(tag); rules.set(tag, r); }
  return r.select(n);
};

/** The text for a key from a catalogue (fallback catalogue second), with {name} replaced from vars.
 *  tag: the language's BCP-47 tag, for its plural rules. */
export function lookup(cat: Catalogue, fallback: Catalogue, key: string, vars: Vars = {}, tag = 'en'): string {
  let v = cat[key] ?? fallback[key];
  if (v == null) return key;
  if (typeof v === 'object') {
    const n = typeof vars.n === 'number' ? vars.n : Number(vars.n);
    v = (n === 0 && v.zero) || v[category(tag, Number.isFinite(n) ? n : 0)] || (n === 1 ? v.one : v.other);
  }
  return v.replace(/\{(\w+)\}/g, (m: string, k: string) => (vars[k] == null ? m : String(vars[k])));
}
