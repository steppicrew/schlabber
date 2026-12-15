// Languages: German (the original) and English. One flat catalogue per language in this folder; German
// is also the fallback for a key English lacks. Drink, category and animal names live in data.ts in
// German; their English names are in en.ts under drink.<id>, cat.<id>, animal.<id> and so on.
import de from './de.ts';
import en from './en.ts';
import { lookup, type Catalogue, type Vars } from './types.ts';

export type Lang = 'de' | 'en';
/** '' follows the system language. */
export type LangPref = Lang | '';

const CATALOGUES: Record<Lang, Catalogue> = { de, en };
export const LANGS: readonly Lang[] = ['de', 'en'];
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);
let active: Lang = 'de';

/** The language a preference stands for: '' follows the system (German if it asks for German, else English). */
export function resolve(pref: unknown): Lang {
  if (isLang(pref)) return pref;
  const asked: readonly string[] = typeof navigator === 'undefined' ? []
    : navigator.languages?.length ? navigator.languages : [navigator.language];
  return asked.some((l) => typeof l === 'string' && l.toLowerCase().startsWith('de')) ? 'de' : 'en';
}

/** BCP-47 tag for Intl formatting. */
export const tag = (): string => (active === 'de' ? 'de-DE' : 'en-GB');
let nf = new Intl.NumberFormat('de-DE');

/** Sets the active language from the user's preference; returns it. */
export function setLang(pref: unknown): Lang {
  active = resolve(pref);
  if (typeof document !== 'undefined') document.documentElement.lang = active;
  nf = new Intl.NumberFormat(tag());
  return active;
}

export const locale = (): Lang => active;

/**
 * The text for a key in the active language, with {name} replaced from vars. A key whose value is an
 * object picks a plural form by vars.n: { one, other } (and optionally zero).
 */
export const t = (key: string, vars: Vars = {}): string => lookup(CATALOGUES[active], de, key, vars);

/** The active language's text for a key, or the given German fallback (data names). */
export const tr = (key: string, fallback: string): string => {
  if (active === 'de') return fallback;
  const v = CATALOGUES[active][key];
  return typeof v === 'string' ? v : fallback;
};

/* ------------------------------------------------------------------ formatting */
export const num = (n: number): string => nf.format(n);
export const numDigits = (n: number, digits: number): string => n.toLocaleString(tag(), { maximumFractionDigits: digits });
export const date = (d: Date, opts?: Intl.DateTimeFormatOptions): string => d.toLocaleDateString(tag(), opts);
export const time = (d: Date): string => d.toLocaleTimeString(tag(), { hour: '2-digit', minute: '2-digit' });
/** A decimal like 4.5 as the language writes it (4,5 in German). */
export const dec = (n: number): string => numDigits(n, 2);
