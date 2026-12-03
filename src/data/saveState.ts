import { create } from 'zustand';

/**
 * A quiet, shared picture of local saving: how many writes are in flight,
 * when the last one finished, and the last failure in plain words. Panels
 * show it as a small "Saved" / "Saving…" mark, never as a pop-up.
 */
interface SaveState {
  pending: number;
  lastSaved: number;
  error: string | null;
}

export const useSaveState = create<SaveState>(() => ({ pending: 0, lastSaved: 0, error: null }));

type Listener = (message: string) => void;
let onFailure: Listener | null = null;

/** The UI registers how to surface a failure (a gentle toast). */
export function onSaveFailure(fn: Listener) {
  onFailure = fn;
}

export function describeStorageError(err: unknown): string {
  const name = (err as { name?: string } | null)?.name ?? '';
  if (name === 'QuotaExceededError' || /quota/i.test(String(err))) {
    return 'This device is out of space for Sanctum. Export a backup and free some room.';
  }
  if (name === 'InvalidStateError' || name === 'UnknownError') {
    return 'The browser’s storage is unavailable right now (private browsing?). Changes may not be kept.';
  }
  return 'Something could not be saved. Your work is still open; try again in a moment.';
}

/** Follow a write so the save indicator stays truthful. Rethrows failures. */
export async function track<T>(p: Promise<T>): Promise<T> {
  useSaveState.setState((s) => ({ pending: s.pending + 1 }));
  try {
    const out = await p;
    useSaveState.setState((s) => ({ pending: s.pending - 1, lastSaved: Date.now(), error: null }));
    return out;
  } catch (err) {
    const message = describeStorageError(err);
    useSaveState.setState((s) => ({ pending: s.pending - 1, error: message }));
    onFailure?.(message);
    throw err;
  }
}

/** Resolves once no write is in flight (at most `timeout` ms later). */
export function whenSaved(timeout = 3000): Promise<void> {
  if (useSaveState.getState().pending === 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      off();
      resolve();
    };
    const timer = setTimeout(done, timeout);
    const off = useSaveState.subscribe((s) => s.pending === 0 && done());
  });
}
