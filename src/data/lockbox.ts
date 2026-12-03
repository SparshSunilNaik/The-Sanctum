import { base64ToBuffer, bufferToBase64 } from './backup';

/**
 * Passphrase-locked backups. The backup JSON is encrypted with AES-GCM
 * (256-bit) under a key derived from the passphrase with PBKDF2-SHA-256.
 * The header travels in the clear (so the file can be recognised) and is
 * bound to the ciphertext as additional authenticated data, so changing
 * any of it makes decryption fail rather than produce something wrong.
 *
 * There is no recovery: a forgotten passphrase means the file cannot be
 * opened, by anyone. Nothing about the passphrase is stored.
 */

export const LOCKED_KIND = 'sanctum-locked-backup';
export const LOCK_ITERATIONS = 600_000;
export const MIN_PASSPHRASE = 8;

export interface LockedHeader {
  kind: typeof LOCKED_KIND;
  v: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  createdAt: string;
}

export interface LockedBackup extends LockedHeader {
  data: string;
}

export class LockError extends Error {}

const enc = new TextEncoder();
const dec = new TextDecoder();

function headerBytes(h: LockedHeader): Uint8Array<ArrayBuffer> {
  // A fixed field order so the same header always gives the same bytes.
  return new Uint8Array(enc.encode(JSON.stringify([h.kind, h.v, h.kdf.name, h.kdf.hash, h.kdf.iterations, h.kdf.salt, h.cipher.name, h.cipher.iv, h.createdAt])));
}

async function deriveKey(passphrase: string, salt: ArrayBuffer, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function lockText(plain: string, passphrase: string, iterations = LOCK_ITERATIONS): Promise<LockedBackup> {
  if (passphrase.length < MIN_PASSPHRASE) throw new LockError(`Use at least ${MIN_PASSPHRASE} characters.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const header: LockedHeader = {
    kind: LOCKED_KIND,
    v: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: bufferToBase64(salt.buffer) },
    cipher: { name: 'AES-GCM', iv: bufferToBase64(iv.buffer) },
    createdAt: new Date().toISOString(),
  };
  const key = await deriveKey(passphrase, salt.buffer, iterations);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: headerBytes(header) }, key, enc.encode(plain));
  return { ...header, data: bufferToBase64(data) };
}

export function isLocked(value: unknown): value is LockedBackup {
  return !!value && typeof value === 'object' && (value as { kind?: unknown }).kind === LOCKED_KIND;
}

export async function unlockText(locked: unknown, passphrase: string): Promise<string> {
  if (!isLocked(locked)) throw new LockError('This is not a locked Sanctum backup.');
  const l = locked;
  if (l.v !== 1 || l.kdf?.name !== 'PBKDF2' || l.kdf.hash !== 'SHA-256' || l.cipher?.name !== 'AES-GCM') {
    throw new LockError('This locked backup was made by a newer version of Sanctum.');
  }
  const iterations = Number(l.kdf.iterations);
  // Refuse absurd work factors from a tampered file (it could hang the device).
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 5_000_000) throw new LockError('The locked backup is damaged.');
  let salt: ArrayBuffer;
  let iv: ArrayBuffer;
  let data: ArrayBuffer;
  try {
    salt = base64ToBuffer(l.kdf.salt);
    iv = base64ToBuffer(l.cipher.iv);
    data = base64ToBuffer(l.data);
  } catch {
    throw new LockError('The locked backup is damaged.');
  }
  const key = await deriveKey(passphrase, salt, iterations);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: headerBytes(l) }, key, data);
    return dec.decode(plain);
  } catch {
    throw new LockError('That passphrase does not open this backup.');
  }
}
