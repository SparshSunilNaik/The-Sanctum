// Creates the salted password verifier that the access gate checks against.
// Node-side twin of src/auth/verifier.ts: both use PBKDF2-HMAC-SHA-256 over
// the NFC-normalised UTF-8 password, so a verifier made here verifies in the
// browser with Web Crypto.
import { pbkdf2Sync, randomBytes } from 'node:crypto';

export const DEFAULT_ITERATIONS = 600_000;
export const HASH_BYTES = 32;
export const SALT_BYTES = 16;

/**
 * @param {string} id
 * @param {string} password
 * @param {{ iterations?: number, salt?: Buffer }} [opts]
 */
export function createVerifier(id, password, opts = {}) {
  const iterations = opts.iterations ?? DEFAULT_ITERATIONS;
  const salt = opts.salt ?? randomBytes(SALT_BYTES);
  const hash = pbkdf2Sync(Buffer.from(password.normalize('NFC'), 'utf8'), salt, iterations, HASH_BYTES, 'sha256');
  return {
    version: 1,
    id: id.trim(),
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: salt.toString('base64'),
    hash: hash.toString('base64'),
  };
}
