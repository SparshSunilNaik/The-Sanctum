import { create } from 'zustand';
import { cryptoAvailable, parseVerifier, verifierFingerprint, verifyCredentials, type Verifier } from './verifier';
import { forgetSession, readSession, rememberSession, sessionValid } from './session';

export type AuthStatus = 'checking' | 'locked' | 'remembered' | 'unlocked' | 'unavailable';

interface AuthState {
  status: AuthStatus;
  /** Why the gate cannot open here (insecure context, missing verifier). */
  problem: string | null;
  failures: number;
  /** Time (ms) until which another attempt is held back. */
  waitUntil: number;
}

export const useAuth = create<AuthState>(() => ({ status: 'checking', problem: null, failures: 0, waitUntil: 0 }));

let verifier: Verifier | null = null;
let fingerprint: string | null = null;

export const VERIFIER_URL = `${import.meta.env.BASE_URL}auth/verifier.json`;

async function loadVerifier(): Promise<Verifier | null> {
  // Development only (removed from production builds): try the gate with a
  // throwaway key without touching the real verifier file.
  if (import.meta.env.DEV) {
    const override = localStorage.getItem('sanctum.dev-verifier');
    if (override) return parseVerifier(JSON.parse(override));
  }
  const res = await fetch(VERIFIER_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`verifier ${res.status}`);
  return parseVerifier(await res.json());
}

/** Decide at start-up whether the door is locked or this device is remembered. */
export async function initAuth() {
  const session = readSession();
  let fetchFailed = false;
  try {
    verifier = await loadVerifier();
  } catch {
    verifier = null;
    fetchFailed = true;
  }
  if (verifier && cryptoAvailable()) {
    fingerprint = await verifierFingerprint(verifier);
  }

  if (sessionValid(session, verifier ? fingerprint : fetchFailed ? null : '')) {
    useAuth.setState({ status: 'remembered' });
    return;
  }
  if (session) forgetSession();
  if (!cryptoAvailable()) {
    useAuth.setState({ status: 'unavailable', problem: 'Signing in needs a secure (https) connection.' });
  } else if (!verifier) {
    useAuth.setState({
      status: 'unavailable',
      problem: fetchFailed ? 'The door key could not be loaded. Check the connection and try again.' : 'No password has been set for this house.',
    });
  } else {
    useAuth.setState({ status: 'locked' });
  }
}

/** Gentle back-off: a few free tries, then an increasing pause. */
export function backoffMs(failures: number): number {
  if (failures < 3) return 0;
  return Math.min(30_000, 1000 * 2 ** (failures - 3));
}

export async function signIn(id: string, password: string): Promise<boolean> {
  const s = useAuth.getState();
  if (!verifier || !fingerprint || Date.now() < s.waitUntil) return false;
  const ok = await verifyCredentials(verifier, id, password);
  if (ok) {
    rememberSession(verifier.id, fingerprint);
    useAuth.setState({ status: 'unlocked', failures: 0, waitUntil: 0 });
  } else {
    const failures = s.failures + 1;
    const pause = backoffMs(failures);
    useAuth.setState({ failures, waitUntil: pause > 0 ? Date.now() + pause : 0 });
  }
  return ok;
}

/** Sign out on this device. The caller reloads to the front door. */
export function signOut() {
  forgetSession();
  useAuth.setState({ status: 'locked' });
}
