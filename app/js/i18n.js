// Languages: German (the original) and English. One flat catalogue per language in i18n/; German is
// also the fallback for a key English lacks. Drink, category and animal names live in data.js in
// German; their English names are in en.js under drink.<id>, cat.<id>, animal.<id> and so on.
import de from './i18n/de.js';
import en from './i18n/en.js';

const CATALOGUES = { de, en };
export const LANGS = ['de', 'en'];
let active = 'de';

/** The language a preference stands for: '' follows the system (German if it asks for German, else English). */
export function resolve(pref) {
  if (LANGS.includes(pref)) return pref;
  const asked = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
  return asked.some((l) => typeof l === 'string' && l.toLowerCase().startsWith('de')) ? 'de' : 'en';
}

/** Sets the active language from the user's preference; returns it. */
export function setLang(pref) {
  active = resolve(pref);
  if (typeof document !== 'undefined') document.documentElement.lang = active;
  nf = new Intl.NumberFormat(tag());
  return active;
}

export const locale = () => active;
/** BCP-47 tag for Intl formatting. */
export const tag = () => (active === 'de' ? 'de-DE' : 'en-GB');

/**
 * The text for a key in the active language, with {name} replaced from vars. A key whose value is an
 * object picks a plural form by vars.n: { one, other } (and optionally zero).
 */
export function t(key, vars = {}) {
  let v = CATALOGUES[active][key] ?? de[key];
  if (v == null) return key;
  if (typeof v === 'object') v = (vars.n === 0 && v.zero) || (vars.n === 1 ? v.one : v.other);
  return v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] == null ? m : String(vars[k])));
}

/** The active language's text for a key, or the given German fallback (data names). */
export const tr = (key, fallback) => (active === 'de' ? fallback : CATALOGUES[active][key] ?? fallback);

/* ------------------------------------------------------------------ formatting */
let nf = new Intl.NumberFormat('de-DE');
export const num = (n) => nf.format(n);
export const numDigits = (n, digits) => n.toLocaleString(tag(), { maximumFractionDigits: digits });
export const date = (d, opts) => d.toLocaleDateString(tag(), opts);
export const time = (d) => d.toLocaleTimeString(tag(), { hour: '2-digit', minute: '2-digit' });
/** A decimal like 4.5 as the language writes it (4,5 in German). */
export const dec = (n) => numDigits(n, 2);
