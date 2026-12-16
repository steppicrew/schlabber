// The app's languages are listed in langs.ts; one flat catalogue per language in this folder. German is
// the original and holds the drink, category and animal names (in data.ts); every other catalogue has
// them under drink.<id>, cat.<id>, animal.<id> and so on. A key a catalogue lacks falls back to English,
// then German.
import { CATALOGUES, FALLBACK } from './catalogues.ts';
import { LANG_LIST, type Lang } from './langs.ts';
import { lookup, type Vars } from './types.ts';

export type { Lang } from './langs.ts';
export { CATALOGUES, FALLBACK } from './catalogues.ts';
/** '' follows the system language. */
export type LangPref = Lang | '';

export const LANGS: readonly Lang[] = LANG_LIST.map((l) => l.code);
export const LANG_NAMES = Object.fromEntries(LANG_LIST.map((l) => [l.code, l.label])) as Record<Lang, string>;
const TAGS = Object.fromEntries(LANG_LIST.map((l) => [l.code, l.tag])) as Record<Lang, string>;
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);
let active: Lang = 'de';

/** The app language for a system language tag ('nb-NO', 'pt-BR', 'zh-Hans-CN' …), or null. */
export function langFor(asked: string): Lang | null {
  const base = asked.toLowerCase().split(/[-_]/)[0] ?? '';
  const code = base === 'no' || base === 'nn' ? 'nb' : base;
  return isLang(code) ? code : null;
}

/** The language a preference stands for: '' follows the system (its first language the app has, else English). */
export function resolve(pref: unknown): Lang {
  if (isLang(pref)) return pref;
  const asked: readonly string[] = typeof navigator === 'undefined' ? []
    : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const a of asked) {
    const l = typeof a === 'string' ? langFor(a) : null;
    if (l) return l;
  }
  return 'en';
}

/** BCP-47 tag for Intl formatting. */
export const tag = (): string => TAGS[active];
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
 * object picks a plural form by vars.n with the language's plural rules (see types.ts).
 */
export const t = (key: string, vars: Vars = {}): string => lookup(CATALOGUES[active], FALLBACK, key, vars, tag());

/** The active language's text for a key, or the given German fallback (data names). */
export const tr = (key: string, fallback: string): string => {
  if (active === 'de') return fallback;
  const v = CATALOGUES[active][key] ?? CATALOGUES.en[key];
  return typeof v === 'string' ? v : fallback;
};

/* ------------------------------------------------------------------ formatting */
export const num = (n: number): string => nf.format(n);
export const numDigits = (n: number, digits: number): string => n.toLocaleString(tag(), { maximumFractionDigits: digits });
export const date = (d: Date, opts?: Intl.DateTimeFormatOptions): string => d.toLocaleDateString(tag(), opts);
export const time = (d: Date): string => d.toLocaleTimeString(tag(), { hour: '2-digit', minute: '2-digit' });
/** A decimal like 4.5 as the language writes it (4,5 in German). */
export const dec = (n: number): string => numDigits(n, 2);
