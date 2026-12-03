import { useEffect, useRef, useState, type FormEvent } from 'react';
import { audio } from '../audio/engine';
import { useAuth, signIn, backoffMs } from '../auth/store';
import { arrive } from '../auth/arrival';
import { restoredRoom } from '../state/location';
import { ROOM_BY_ID } from '../world/layout';

type Phase = 'door' | 'opening' | 'greeting' | 'gone';

function unlockAudio() {
  // Must run inside the tap or key press itself for Safari to allow sound.
  audio.start().catch(() => undefined);
}

/**
 * The front door of Sanctum. Signed-out visitors see a small sign-in card;
 * a remembered device sees a single "Enter". Either way the door swings open
 * and the camera walks in, and a quiet "Welcome home" marks the threshold.
 */
export function Entrance({ ready }: { ready: boolean }) {
  const status = useAuth((s) => s.status);
  const problem = useAuth((s) => s.problem);
  const waitUntil = useAuth((s) => s.waitUntil);
  const [phase, setPhase] = useState<Phase>('door');
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [shake, setShake] = useState(0);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Count down a back-off pause.
  useEffect(() => {
    setNow(Date.now());
    if (waitUntil <= Date.now()) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [waitUntil]);

  useEffect(() => {
    if (phase !== 'greeting') return;
    const t = window.setTimeout(() => setPhase('gone'), 4200);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === 'gone') return null;

  const openDoor = () => {
    setPhase('opening');
    arrive(() => setPhase('greeting'));
  };

  const enter = () => {
    unlockAudio();
    openDoor();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !ready) return;
    unlockAudio();
    setBusy(true);
    setError(null);
    let ok = false;
    try {
      ok = await signIn(id, password);
    } catch {
      ok = false;
    }
    setBusy(false);
    if (ok) {
      setPassword('');
      (document.activeElement as HTMLElement | null)?.blur();
      openDoor();
      return;
    }
    setPassword('');
    setShake((n) => n + 1);
    const failures = useAuth.getState().failures;
    setError(backoffMs(failures) > 0 ? 'That isn’t the key. Take a breath before trying again.' : 'That isn’t the key to this door.');
    passwordRef.current?.focus();
  };

  const waiting = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  const room = restoredRoom();
  const leaving = phase !== 'door';

  return (
    <>
      <div className={`entrance ${leaving ? 'leaving' : ''}`} data-testid="entrance" aria-hidden={leaving}>
        <div className="entrance-card">
          <h1 className="mark">SANCTUM</h1>

          {status === 'checking' && <p className="tag">Opening…</p>}

          {status === 'remembered' && (
            <>
              <p className="tag">Welcome back.</p>
              <button className="enter" onClick={enter} disabled={!ready || leaving} data-testid="enter">
                {ready ? 'Enter' : 'Opening…'}
              </button>
              {room && <p className="hint">You were in the {ROOM_BY_ID[room].name.toLowerCase()}.</p>}
            </>
          )}

          {(status === 'locked' || status === 'unlocked') && (
            <form
              className={`login ${shake ? (shake % 2 ? 'shake-a' : 'shake-b') : ''}`}
              onSubmit={submit}
              data-testid="login-form"
              aria-label="Sign in"
            >
              <p className="tag">A private home. Please sign in.</p>
              <label>
                <span>ID</span>
                <input
                  data-testid="login-id"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  required
                />
              </label>
              <label>
                <span>Password</span>
                <input
                  ref={passwordRef}
                  data-testid="login-password"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
              <p className="login-error" role="alert" aria-live="polite" data-testid="login-error">
                {error ?? ''}
              </p>
              <button
                className="enter"
                type="submit"
                data-testid="login-submit"
                disabled={!ready || busy || waiting > 0 || leaving}
              >
                {!ready ? 'Opening…' : busy ? 'Unlocking…' : waiting > 0 ? `Wait ${waiting}s` : 'Open the door'}
              </button>
            </form>
          )}

          {status === 'unavailable' && (
            <>
              <p className="tag">The door won’t open here.</p>
              <p className="hint" data-testid="login-problem">
                {problem}
              </p>
              <button className="enter" onClick={() => window.location.reload()}>
                Try again
              </button>
            </>
          )}
        </div>
        <p className="entrance-note">Private to its owner · everything stays on this device</p>
      </div>
      {phase === 'greeting' && (
        <p className="welcome-home" data-testid="welcome-home" role="status">
          Welcome home
        </p>
      )}
    </>
  );
}
