/**
 * The remembered sign-in. Kept in localStorage so it survives reloads and
 * home-screen (PWA) launches. It holds no secret: only the ID and the
 * verifier fingerprint it was granted for.
 */

export const SESSION_KEY = 'sanctum.session';

export interface StoredSession {
  id: string;
  fp: string;
  at: number;
}

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function store(): KV | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readSession(s: KV | null = store()): StoredSession | null {
  if (!s) return null;
  try {
    const raw = JSON.parse(s.getItem(SESSION_KEY) ?? 'null') as Partial<StoredSession> | null;
    if (!raw || typeof raw.id !== 'string' || typeof raw.fp !== 'string' || typeof raw.at !== 'number') return null;
    return { id: raw.id, fp: raw.fp, at: raw.at };
  } catch {
    return null;
  }
}

export function rememberSession(id: string, fp: string, s: KV | null = store()) {
  s?.setItem(SESSION_KEY, JSON.stringify({ id, fp, at: Date.now() } satisfies StoredSession));
}

export function forgetSession(s: KV | null = store()) {
  s?.removeItem(SESSION_KEY);
}

/** A stored session counts only for the verifier it was granted under. */
export function sessionValid(session: StoredSession | null, fingerprint: string | null): boolean {
  if (!session) return false;
  // Offline with no copy of the verifier: honour the remembered session.
  if (fingerprint === null) return true;
  return session.fp === fingerprint;
}
