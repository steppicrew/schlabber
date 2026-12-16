#!/usr/bin/env node
// Checks the translations against English (src/i18n/en.ts), per language:
//   node werkzeug/check-i18n.mjs            # all languages
//   node werkzeug/check-i18n.mjs fr pl      # some
//
// For each language it checks
//   src/i18n/<code>.ts                    every English key, the same {placeholders} and <tags>, and
//                                         the plural forms the language's rules need (Intl.PluralRules)
//   store-listing/<play>/                 title.txt ≤ 30, short-description.txt ≤ 80,
//                                         full-description.txt ≤ 4000, extra.json {graphicTag, graphicSub, name}
//   release-notes/<play>.txt              ≤ 500 characters
//   android/.../values-<res>/strings.xml  the strings of values/strings.xml marked for translation
//   werkzeug/privacy/i18n/<code>.json     {label, labels: {updated, languages}, policy: {title, intro, sections}}
//                                         (German and English live in POLICY.json itself)
// Exit code 1 when anything is wrong.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { LANG_LIST } = await import(join(root, 'src/i18n/langs.ts'));
const en = (await import(join(root, 'src/i18n/en.ts'))).default;
const wanted = process.argv.slice(2);
const langs = LANG_LIST.filter((l) => (wanted.length ? wanted.includes(l.code) : l.code !== 'en'));
let failed = false;

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const tags = (s) => [...s.matchAll(/<\/?[a-z]+[^>]*>/g)].map((m) => m[0].replace(/\s.*>/, '>')).sort();
const forms = (v) => (typeof v === 'string' ? [v] : Object.values(v));
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const union = (v, f) => [...new Set(forms(v).flatMap(f))].sort();

const ANDROID_KEYS = [...readFileSync(join(root, 'android/app/src/main/res/values/strings.xml'), 'utf8').matchAll(/<string name="(connect_\w+)">/g)].map((m) => m[1]);

for (const l of langs) {
  const errors = [];
  const err = (m) => errors.push(m);
  const len = (s) => [...s].length;

  // --- app catalogue
  if (l.code !== 'de') {
    const cat = (await import(join(root, `src/i18n/${l.code}.ts`))).default;
    const need = new Intl.PluralRules(l.tag).resolvedOptions().pluralCategories.filter((c) => c !== 'zero');
    for (const [key, ev] of Object.entries(en)) {
      const v = cat[key];
      if (v == null) { err(`missing ${key}`); continue; }
      if (typeof ev !== typeof v) { err(`${key}: ${typeof ev === 'object' ? 'plural expected' : 'plain text expected'}`); continue; }
      if (!same(union(v, placeholders), union(ev, placeholders))) err(`${key}: placeholders ${union(v, placeholders)} ≠ ${union(ev, placeholders)}`);
      for (const f of forms(v)) {
        if (!same(tags(f), tags(forms(ev)[0]))) err(`${key}: markup differs from English`);
        if (!f.trim() && forms(ev).some((e) => e.trim())) err(`${key}: empty`);
      }
      if (typeof v === 'object') for (const c of need) if (!v[c]) err(`${key}: plural form "${c}" missing`);
    }
    for (const key of Object.keys(cat)) if (!(key in en)) err(`extra key ${key}`);
  }

  // --- store listing
  if (l.code !== 'de') {
    const dir = join(root, 'store-listing', l.play);
    for (const [file, max] of [['title.txt', 30], ['short-description.txt', 80], ['full-description.txt', 4000]]) {
      const p = join(dir, file);
      if (!existsSync(p)) { err(`store-listing/${l.play}/${file} missing`); continue; }
      const n = len(readFileSync(p, 'utf8').trim());
      if (!n || n > max) err(`store-listing/${l.play}/${file}: ${n} characters (1–${max})`);
    }
    const extra = join(dir, 'extra.json');
    if (!existsSync(extra)) err(`store-listing/${l.play}/extra.json missing`);
    else {
      const x = JSON.parse(readFileSync(extra, 'utf8'));
      for (const k of ['graphicTag', 'graphicSub', 'name']) if (typeof x[k] !== 'string' || !x[k]) err(`extra.json: ${k} missing`);
    }
    const notes = join(root, 'release-notes', `${l.play}.txt`);
    if (!existsSync(notes)) err(`release-notes/${l.play}.txt missing`);
    else if (len(readFileSync(notes, 'utf8').trim()) > 500) err(`release-notes/${l.play}.txt over 500 characters`);
  }

  // --- Android strings
  if (l.res) {
    const p = join(root, `android/app/src/main/res/values-${l.res}/strings.xml`);
    if (!existsSync(p)) err(`values-${l.res}/strings.xml missing`);
    else {
      const xml = readFileSync(p, 'utf8');
      for (const k of ANDROID_KEYS) {
        const m = xml.match(new RegExp(`<string name="${k}">([^<]*)</string>`));
        if (!m) err(`values-${l.res}: ${k} missing`);
        else if (/(^|[^\\])'/.test(m[1])) err(`values-${l.res}: ${k} has an unescaped apostrophe (write \\')`);
        else if (k !== 'connect_cancel' && k !== 'connect_allow' && !m[1].includes('%1$s')) err(`values-${l.res}: ${k} lacks %1$s`);
      }
    }
  }

  // --- privacy policy
  if (l.code !== 'de' && l.code !== 'en') {
    const p = join(root, `werkzeug/privacy/i18n/${l.code}.json`);
    if (!existsSync(p)) err(`werkzeug/privacy/i18n/${l.code}.json missing`);
    else {
      const x = JSON.parse(readFileSync(p, 'utf8'));
      const ref = JSON.parse(readFileSync(join(root, 'werkzeug/privacy/POLICY.json'), 'utf8')).policies.en;
      if (!x.label || !x.labels?.updated || !x.labels?.languages) err('privacy: label/labels missing');
      if (!x.policy?.title || !Array.isArray(x.policy?.intro) || !Array.isArray(x.policy?.sections)) err('privacy: policy incomplete');
      else if (x.policy.sections.length !== ref.sections.length) err(`privacy: ${x.policy.sections.length} sections, English has ${ref.sections.length}`);
    }
  }

  if (errors.length) {
    failed = true;
    console.log(`✗ ${l.code}: ${errors.length} problem(s)`);
    for (const e of errors.slice(0, 40)) console.log(`    ${e}`);
    if (errors.length > 40) console.log(`    … and ${errors.length - 40} more`);
  } else console.log(`✓ ${l.code}`);
}
process.exit(failed ? 1 : 0);
