#!/usr/bin/env node
// Uploads build-output/schlabber-<version>.aab to a Google Play track with the Play Developer API.
//
//   node werkzeug/play-upload.mjs                    # internal testing
//   node werkzeug/play-upload.mjs --track alpha      # another track
//   node werkzeug/play-upload.mjs --draft            # upload, but leave the release as a draft
//   node werkzeug/play-upload.mjs --status           # what Play holds: listings, images, tracks
//   node werkzeug/play-upload.mjs --listing          # store texts, screenshots, icon, feature graphic only
//   node werkzeug/play-upload.mjs --promote --track production   # the uploaded build onto another track
//
// --listing reads, for every language of src/i18n/langs.ts, store-listing/<play tag>/{title,short-description,full-description}.txt, the
// screenshots in store-listing/screenshots/<lang>/ (werkzeug/screenshots.mjs) and the graphics in
// store-listing/graphics/ (icon-512.png, feature-graphic.png). --promote takes the versionCode from
// package.json, which Play must already hold (a versionCode can be uploaded only once), and the
// release notes from release-notes/<lang>.txt.
//
// Build first: werkzeug/android-build.sh. Auth: PLAY_SERVICE_ACCOUNT_JSON in .env. Everything
// happens in one edit, committed at the end, so a failure leaves Play untouched.
import { readFileSync, existsSync, createReadStream, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { google } from 'googleapis';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i < 0 ? fallback : argv[i + 1]; };
const track = arg('track', 'internal');
const draft = argv.includes('--draft');
const status = argv.includes('--status');
const listing = argv.includes('--listing');
const promote = argv.includes('--promote');
const { LANG_LIST } = await import(resolve(root, 'src/i18n/langs.ts'));
const LANGS = LANG_LIST.map((l) => l.play);

// .env as the shell would read it, without expansion beyond $HOME.
const env = { ...Object.fromEntries((existsSync(resolve(root, '.env')) ? readFileSync(resolve(root, '.env'), 'utf8') : '')
  .split('\n').map((l) => l.match(/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/)).filter(Boolean)
  .map(([, k, v]) => [k, v.trim().replace(/^["']|["']$/g, '').replace('$HOME', process.env.HOME)])), ...process.env };

const keyFile = env.PLAY_SERVICE_ACCOUNT_JSON;
if (!keyFile || !existsSync(keyFile)) throw new Error('PLAY_SERVICE_ACCOUNT_JSON missing or not found (see .env.example)');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const packageName = JSON.parse(readFileSync(resolve(root, 'capacitor.config.json'), 'utf8')).appId;
const aab = resolve(root, `build-output/schlabber-${pkg.version}.aab`);
if (!status && !listing && !promote && !existsSync(aab)) throw new Error(`${aab} not found — run werkzeug/android-build.sh first`);

const auth = new google.auth.GoogleAuth({ keyFile, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
const play = google.androidpublisher({ version: 'v3', auth });

const text = (lang, name) => readFileSync(resolve(root, 'store-listing', lang, `${name}.txt`), 'utf8').trim();

async function showStatus(editId) {
  for (const lang of LANGS) {
    const l = await play.edits.listings.get({ packageName, editId, language: lang }).then((r) => r.data, () => null);
    console.log(`${lang}: ${l ? `"${l.title}" · ${l.shortDescription?.length ?? 0}/${l.fullDescription?.length ?? 0} chars` : 'no listing'}`);
    for (const imageType of l ? ['icon', 'featureGraphic', 'phoneScreenshots'] : []) {
      const { data } = await play.edits.images.list({ packageName, editId, language: lang, imageType });
      console.log(`  ${imageType}: ${data.images?.length ?? 0}`);
    }
  }
  const { data } = await play.edits.tracks.list({ packageName, editId });
  for (const t of data.tracks ?? []) console.log(`track ${t.track}: ${(t.releases ?? []).map((r) => `${r.name} [${r.versionCodes}] ${r.status}`).join(', ') || '—'}`);
}

async function uploadListing(editId) {
  const graphics = resolve(root, 'store-listing/graphics');
  for (const lang of LANGS) {
    await play.edits.listings.update({
      packageName, editId, language: lang,
      requestBody: { language: lang, title: text(lang, 'title'), shortDescription: text(lang, 'short-description'), fullDescription: text(lang, 'full-description') },
    });
    const upload = async (imageType, file) => {
      await play.edits.images.upload({ packageName, editId, language: lang, imageType, media: { mimeType: 'image/png', body: createReadStream(file) } });
    };
    for (const [imageType, file] of [['icon', 'icon-512.png'], ['featureGraphic', `feature-graphic-${lang}.png`]]) {
      const path = resolve(graphics, file);
      if (!existsSync(path)) throw new Error(`${path} fehlt`);
      await play.edits.images.deleteall({ packageName, editId, language: lang, imageType });
      await upload(imageType, path);
    }
    const dir = resolve(root, 'store-listing/screenshots', lang);
    const shots = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
    if (shots.length < 2) throw new Error(`${dir}: Play wants at least 2 screenshots`);
    await play.edits.images.deleteall({ packageName, editId, language: lang, imageType: 'phoneScreenshots' });
    for (const f of shots) await upload('phoneScreenshots', resolve(dir, f));
    console.log(`${lang}: texts, icon, feature graphic and ${shots.length} screenshots`);
  }
}

const notes = () => LANGS.map((language) => ({ language, text: readFileSync(resolve(root, 'release-notes', `${language}.txt`), 'utf8').trim() }));

const { data: edit } = await play.edits.insert({ packageName });
const editId = edit.id;
try {
  if (status) {
    await showStatus(editId);
    await play.edits.delete({ packageName, editId });
    process.exit(0);
  }
  if (listing) {
    await uploadListing(editId);
  } else if (promote) {
    const code = String(pkg.androidVersionCode);
    await play.edits.tracks.update({
      packageName, editId, track,
      requestBody: { track, releases: [{ name: pkg.version, versionCodes: [code], status: draft ? 'draft' : 'completed', releaseNotes: notes() }] },
    });
  } else {
    console.log(`uploading ${aab.replace(root + '/', '')} (versionCode ${pkg.androidVersionCode}) …`);
    const { data: bundle } = await play.edits.bundles.upload({
      packageName, editId, media: { mimeType: 'application/octet-stream', body: createReadStream(aab) },
    });
    if (bundle.versionCode !== pkg.androidVersionCode) throw new Error(`Play read versionCode ${bundle.versionCode}, package.json says ${pkg.androidVersionCode}`);
    // R8's mapping, so Play shows crash reports with the real class and method names
    const mapping = `${aab}.mapping.txt`;
    if (existsSync(mapping)) {
      await play.edits.deobfuscationfiles.upload({
        packageName, editId, apkVersionCode: bundle.versionCode, deobfuscationFileType: 'proguard',
        media: { mimeType: 'application/octet-stream', body: createReadStream(mapping) },
      });
      console.log('mapping uploaded');
    }
    await play.edits.tracks.update({
      packageName, editId, track,
      requestBody: { track, releases: [{ name: pkg.version, versionCodes: [String(bundle.versionCode)], status: draft ? 'draft' : 'completed' }] },
    });
  }
  await play.edits.commit({ packageName, editId });
  if (listing) console.log('Store listing updated.');
  else console.log(`${pkg.version} (${pkg.androidVersionCode}) is on track "${track}"${draft ? ' as a draft' : ''}.`);
} catch (e) {
  await play.edits.delete({ packageName, editId }).catch(() => {});
  throw e;
}
