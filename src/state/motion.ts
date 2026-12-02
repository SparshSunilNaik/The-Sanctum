import { usePrefs } from './prefs';

const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Honour the in-app setting first, then the operating system preference. */
export function prefersReducedMotion(): boolean {
  const m = usePrefs.getState().motion;
  if (m === 'reduce') return true;
  if (m === 'full') return false;
  return !!query?.matches;
}
