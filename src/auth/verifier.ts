/**
 * Client-side access gate: password verification with Web Crypto.
 *
 * The deployed site carries only a salted PBKDF2-HMAC-SHA-256 verifier
 * (public/auth/verifier.json, made by `npm run set-password`). Entering the
 * right ID and password re-derives the same hash. This is a privacy gate on a
 * static site, not server-enforced authentication: anyone with the public
 * files can bypass it, and the verifier can be attacked offline, which is why
 * a long password matters.
 */

export interface Verifier {
  version: 1;
  id: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: Uint8Array;
  hash: Uint8Array;
}

export const MIN_ITERATIONS = 1_000;
export const MAX_ITERATIONS = 10_000_000;

export function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/** Validate the JSON verifier file. Returns null for anything malformed. */
export function parseVerifier(raw: unknown): Verifier | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || r.kdf !== 'PBKDF2-SHA256') return null;
  if (typeof r.id !== 'string' || !r.id.trim()) return null;
  if (typeof r.iterations !== 'number' || !Number.isInteger(r.iterations)) return null;
  if (r.iterations < MIN_ITERATIONS || r.iterations > MAX_ITERATIONS) return null;
  if (typeof r.salt !== 'string' || typeof r.hash !== 'string') return null;
  try {
    const salt = fromBase64(r.salt);
    const hash = fromBase64(r.hash);
    if (salt.length < 16 || hash.length !== 32) return null;
    return { version: 1, id: r.id.trim(), kdf: 'PBKDF2-SHA256', iterations: r.iterations, salt, hash };
  } catch {
    return null;
  }
}

/** Web Crypto exists only in secure contexts (https or localhost). */
export function cryptoAvailable(): boolean {
  return typeof crypto !== 'undefined' && !!crypto.subtle;
}

export async function deriveHash(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password.normalize('NFC')),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** Compare without exiting early, so timing says nothing about where bytes differ. */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** IDs are matched case-insensitively (iPad keyboards like to capitalise). */
export function idMatches(entered: string, expected: string): boolean {
  return entered.trim().toLowerCase() === expected.trim().toLowerCase();
}

export async function verifyCredentials(v: Verifier, id: string, password: string): Promise<boolean> {
  // Always derive, even for a wrong ID, so both failures take the same time.
  const hash = await deriveHash(password, v.salt, v.iterations);
  const ok = constantTimeEqual(hash, v.hash);
  return ok && idMatches(id, v.id);
}

/**
 * A short public fingerprint of the verifier. A remembered session stores
 * this, so changing the password signs every device out.
 */
export async function verifierFingerprint(v: Verifier): Promise<string> {
  const tag = new TextEncoder().encode(`sanctum-session|${v.id.toLowerCase()}|${v.iterations}|`);
  const data = new Uint8Array(tag.length + v.salt.length + v.hash.length);
  data.set(tag, 0);
  data.set(v.salt, tag.length);
  data.set(v.hash, tag.length + v.salt.length);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return toBase64(digest.slice(0, 16));
}
