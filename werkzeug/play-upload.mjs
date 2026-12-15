#!/usr/bin/env node
// Uploads build-output/schlabber-<version>.aab to a Google Play track with the Play Developer API.
//
//   node werkzeug/play-upload.mjs                    # internal testing
//   node werkzeug/play-upload.mjs --track alpha      # another track
//   node werkzeug/play-upload.mjs --draft            # upload, but leave the release as a draft
//
// Build first: werkzeug/android-build.sh. Auth: PLAY_SERVICE_ACCOUNT_JSON in .env. Everything
// happens in one edit, committed at the end, so a failure leaves Play untouched.
import { readFileSync, existsSync, createReadStream } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { google } from 'googleapis';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i < 0 ? fallback : argv[i + 1]; };
const track = arg('track', 'internal');
const draft = argv.includes('--draft');

// .env as the shell would read it, without expansion beyond $HOME.
const env = { ...Object.fromEntries((existsSync(resolve(root, '.env')) ? readFileSync(resolve(root, '.env'), 'utf8') : '')
  .split('\n').map((l) => l.match(/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/)).filter(Boolean)
  .map(([, k, v]) => [k, v.trim().replace(/^["']|["']$/g, '').replace('$HOME', process.env.HOME)])), ...process.env };

const keyFile = env.PLAY_SERVICE_ACCOUNT_JSON;
if (!keyFile || !existsSync(keyFile)) throw new Error('PLAY_SERVICE_ACCOUNT_JSON missing or not found (see .env.example)');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const packageName = JSON.parse(readFileSync(resolve(root, 'capacitor.config.json'), 'utf8')).appId;
const aab = resolve(root, `build-output/schlabber-${pkg.version}.aab`);
if (!existsSync(aab)) throw new Error(`${aab} not found — run werkzeug/android-build.sh first`);

const auth = new google.auth.GoogleAuth({ keyFile, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
const play = google.androidpublisher({ version: 'v3', auth });

const { data: edit } = await play.edits.insert({ packageName });
const editId = edit.id;
try {
  console.log(`uploading ${aab.replace(root + '/', '')} (versionCode ${pkg.androidVersionCode}) …`);
  const { data: bundle } = await play.edits.bundles.upload({
    packageName, editId, media: { mimeType: 'application/octet-stream', body: createReadStream(aab) },
  });
  if (bundle.versionCode !== pkg.androidVersionCode) throw new Error(`Play read versionCode ${bundle.versionCode}, package.json says ${pkg.androidVersionCode}`);
  await play.edits.tracks.update({
    packageName, editId, track,
    requestBody: { track, releases: [{ name: pkg.version, versionCodes: [String(bundle.versionCode)], status: draft ? 'draft' : 'completed' }] },
  });
  await play.edits.commit({ packageName, editId });
  console.log(`${pkg.version} (${bundle.versionCode}) is on track "${track}"${draft ? ' as a draft' : ''}.`);
} catch (e) {
  await play.edits.delete({ packageName, editId }).catch(() => {});
  throw e;
}
