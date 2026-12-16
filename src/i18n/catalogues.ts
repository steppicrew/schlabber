// Every language's catalogue, without the app's runtime (the service worker imports this too).
import deCat from './de.ts';
import enCat from './en.ts';
import frCat from './fr.ts';
import esCat from './es.ts';
import itCat from './it.ts';
import nlCat from './nl.ts';
import plCat from './pl.ts';
import ptCat from './pt.ts';
import csCat from './cs.ts';
import skCat from './sk.ts';
import daCat from './da.ts';
import svCat from './sv.ts';
import nbCat from './nb.ts';
import fiCat from './fi.ts';
import huCat from './hu.ts';
import roCat from './ro.ts';
import hrCat from './hr.ts';
import bgCat from './bg.ts';
import elCat from './el.ts';
import ukCat from './uk.ts';
import trCat from './tr.ts';
import ruCat from './ru.ts';
import jaCat from './ja.ts';
import zhCat from './zh.ts';
import type { Lang } from './langs.ts';
import type { Catalogue } from './types.ts';

export const CATALOGUES: Record<Lang, Catalogue> = {
  de: deCat, en: enCat, fr: frCat, es: esCat, it: itCat, nl: nlCat, pl: plCat, pt: ptCat, cs: csCat, sk: skCat, da: daCat, sv: svCat, nb: nbCat, fi: fiCat, hu: huCat, ro: roCat, hr: hrCat, bg: bgCat, el: elCat, uk: ukCat, tr: trCat, ru: ruCat, ja: jaCat, zh: zhCat,
};
/** English, then German: what a catalogue without a key shows. */
export const FALLBACK: Catalogue = { ...deCat, ...enCat };
