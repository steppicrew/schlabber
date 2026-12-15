// Creates werkzeug/push-keys.json once: VAPID key pair (signs reminder pushes) and BLOB_KEY (encrypts
// stored push addresses). The file is never uploaded; deploy.py copies the values into Netlify as secret env vars.
import { existsSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync, randomBytes } from 'node:crypto';

const file = new URL('./push-keys.json', import.meta.url);
if (existsSync(file) && !process.argv.includes('--ersetzen')) {
  console.log('push-keys.json gibt es schon.');
  process.exit(0);
}
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = privateKey.export({ format: 'jwk' });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
writeFileSync(file, JSON.stringify({
  VAPID_PUBLIC_KEY: pub,
  VAPID_PRIVATE_JWK: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }),
  BLOB_KEY: randomBytes(32).toString('base64url'),
}, null, 2), { mode: 0o600 });
console.log('push-keys.json erstellt.');
