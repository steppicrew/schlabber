// Number formatting and the few catalogue texts that carry markup.
// Numbers follow the active language (i18n): 1.250 ml in German, 1,250 ml in English.
import { num, numDigits, t } from '../i18n/index.ts';

export const fmt = (n: number): string => num(n);
export const ml = (n: number): string => `${num(n)}\u00a0ml`;
export const liters = (n: number, digits = 2): string => `${numDigits(n / 1000, digits)}\u00a0L`;
export const signed = (n: number): string => (n > 0 ? '+' : n < 0 ? '−' : '') + ml(Math.abs(n));
export const pctTxt = (p: number): string => (p < 0 ? '−' : '') + Math.abs(p) + ' %';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ESC[c]!);

/**
 * A catalogue text that holds trusted markup (<b>), for dangerouslySetInnerHTML. Every var is
 * escaped, so user text (a name) can never become markup.
 */
export const th = (key: string, vars: Record<string, string | number> = {}): { __html: string } =>
  ({ __html: t(key, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, esc(v)]))) });
