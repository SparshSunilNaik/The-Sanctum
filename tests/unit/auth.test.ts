// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createVerifier } from '../../scripts/verifier-lib.mjs';
import {
  constantTimeEqual,
  fromBase64,
  idMatches,
  parseVerifier,
  toBase64,
  verifierFingerprint,
  verifyCredentials,
} from '../../src/auth/verifier';
import { forgetSession, readSession, rememberSession, sessionValid, SESSION_KEY } from '../../src/auth/session';
import { backoffMs } from '../../src/auth/store';

const FAST = { iterations: 1000 };

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  };
}

describe('password verifier', () => {
  it('accepts a verifier made by the Node script and checks it with Web Crypto', async () => {
    const v = parseVerifier(createVerifier('Sparsh', 'correct horse battery', FAST))!;
    expect(v).not.toBeNull();
    expect(await verifyCredentials(v, 'Sparsh', 'correct horse battery')).toBe(true);
  });

  it('rejects a wrong password or a wrong ID', async () => {
    const v = parseVerifier(createVerifier('Sparsh', 'correct horse battery', FAST))!;
    expect(await verifyCredentials(v, 'Sparsh', 'correct horse batterY')).toBe(false);
    expect(await verifyCredentials(v, 'Sparsh', '')).toBe(false);
    expect(await verifyCredentials(v, 'Someone', 'correct horse battery')).toBe(false);
  });

  it('matches the ID without caring about case or stray spaces', async () => {
    const v = parseVerifier(createVerifier('Sparsh', 'pässwörd-✓', FAST))!;
    expect(idMatches(' sparsh ', 'Sparsh')).toBe(true);
    expect(await verifyCredentials(v, 'SPARSH', 'pässwörd-✓')).toBe(true);
  });

  it('treats the password as Unicode-normalised text', async () => {
    const composed = 'café-mountain';
    const decomposed = 'café-mountain';
    const v = parseVerifier(createVerifier('Sparsh', composed, FAST))!;
    expect(await verifyCredentials(v, 'Sparsh', decomposed)).toBe(true);
  });

  it('salts every verifier, so the same password never gives the same hash', () => {
    const a = createVerifier('Sparsh', 'same password', FAST);
    const b = createVerifier('Sparsh', 'same password', FAST);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it('never stores the password in the verifier', () => {
    const v = createVerifier('Sparsh', 'a-very-private-phrase', FAST);
    expect(JSON.stringify(v)).not.toContain('a-very-private-phrase');
    expect(Object.keys(v).sort()).toEqual(['hash', 'id', 'iterations', 'kdf', 'salt', 'version']);
  });

  it('refuses malformed verifier files', () => {
    const good = createVerifier('Sparsh', 'whatever123', FAST);
    expect(parseVerifier(null)).toBeNull();
    expect(parseVerifier({ ...good, kdf: 'MD5' })).toBeNull();
    expect(parseVerifier({ ...good, iterations: 10 })).toBeNull();
    expect(parseVerifier({ ...good, salt: toBase64(new Uint8Array(4)) })).toBeNull();
    expect(parseVerifier({ ...good, hash: 'not base64!!' })).toBeNull();
    expect(parseVerifier({ ...good, id: '  ' })).toBeNull();
  });

  it('compares bytes in constant time and round-trips base64', () => {
    const a = new Uint8Array([1, 2, 3]);
    expect(constantTimeEqual(a, new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(a, new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeEqual(a, new Uint8Array([1, 2]))).toBe(false);
    expect(Array.from(fromBase64(toBase64(new Uint8Array([0, 255, 128]))))).toEqual([0, 255, 128]);
  });
});

describe('remembered session', () => {
  it('remembers only the ID and verifier fingerprint', async () => {
    const s = memoryStorage();
    const v = parseVerifier(createVerifier('Sparsh', 'remember me please', FAST))!;
    const fp = await verifierFingerprint(v);
    rememberSession('Sparsh', fp, s);
    const stored = s.raw.get(SESSION_KEY)!;
    expect(stored).not.toContain('remember me please');
    expect(sessionValid(readSession(s), fp)).toBe(true);
  });

  it('is invalidated when the password changes', async () => {
    const s = memoryStorage();
    const before = await verifierFingerprint(parseVerifier(createVerifier('Sparsh', 'first password', FAST))!);
    const after = await verifierFingerprint(parseVerifier(createVerifier('Sparsh', 'second password', FAST))!);
    rememberSession('Sparsh', before, s);
    expect(sessionValid(readSession(s), after)).toBe(false);
  });

  it('is honoured offline when the verifier cannot be fetched', () => {
    const s = memoryStorage();
    rememberSession('Sparsh', 'abc', s);
    expect(sessionValid(readSession(s), null)).toBe(true);
    expect(sessionValid(null, null)).toBe(false);
  });

  it('is forgotten on sign-out and ignores junk', () => {
    const s = memoryStorage();
    rememberSession('Sparsh', 'abc', s);
    forgetSession(s);
    expect(readSession(s)).toBeNull();
    s.setItem(SESSION_KEY, '{not json');
    expect(readSession(s)).toBeNull();
  });

  it('backs off after repeated failures, up to thirty seconds', () => {
    expect(backoffMs(1)).toBe(0);
    expect(backoffMs(2)).toBe(0);
    expect(backoffMs(3)).toBe(1000);
    expect(backoffMs(5)).toBe(4000);
    expect(backoffMs(20)).toBe(30_000);
  });
});
