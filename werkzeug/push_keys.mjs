// Prints a new set of push keys as JSON: the VAPID key pair (signs reminder pushes) and BLOB_KEY
// (encrypts stored push addresses). deploy.py runs it once, keeps the values in .env and copies them
// into Netlify as env vars; nothing here is written to disk or uploaded.
import { generateKeyPairSync, randomBytes } from 'node:crypto';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const jwk = privateKey.export({ format: 'jwk' });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
process.stdout.write(JSON.stringify({
  VAPID_PUBLIC_KEY: pub,
  VAPID_PRIVATE_JWK: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }),
  BLOB_KEY: randomBytes(32).toString('base64url'),
}));
