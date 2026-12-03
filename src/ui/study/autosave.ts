import { useCallback, useEffect, useRef } from 'react';
import { useSession } from '../../state/session';
import { whenSaved } from '../../data/saveState';

const flushers = new Set<() => void>();

/** Write everything waiting in any autosave, and wait for it to land. */
export async function settleAutosaves(): Promise<void> {
  for (const f of flushers) f();
  await whenSaved();
}

/**
 * Save records a moment after the last change, one timer per record, and
 * flush everything pending when the view closes or the page is hidden.
 */
export function useAutosave<T extends { id: string }>(save: (item: T) => Promise<void>, delay = 500) {
  const pending = useRef(new Map<string, { item: T; timer: number }>());
  const saveRef = useRef(save);
  saveRef.current = save;

  const write = useCallback((item: T) => {
    saveRef.current(item).catch(() => {
      useSession.getState().notify('Could not save just now. Your change is kept on screen; try again in a moment.');
    });
  }, []);

  const flush = useCallback(() => {
    for (const { item, timer } of pending.current.values()) {
      window.clearTimeout(timer);
      write(item);
    }
    pending.current.clear();
  }, [write]);

  const schedule = useCallback(
    (item: T) => {
      const old = pending.current.get(item.id);
      if (old) window.clearTimeout(old.timer);
      const timer = window.setTimeout(() => {
        pending.current.delete(item.id);
        write(item);
      }, delay);
      pending.current.set(item.id, { item, timer });
    },
    [delay, write],
  );

  /** Forget a pending save, e.g. for a record that was just deleted. */
  const cancel = useCallback((id: string) => {
    const old = pending.current.get(id);
    if (old) window.clearTimeout(old.timer);
    pending.current.delete(id);
  }, []);

  useEffect(() => {
    const onHide = () => flush();
    flushers.add(flush);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      flushers.delete(flush);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [flush]);

  return { schedule, flush, cancel };
}
