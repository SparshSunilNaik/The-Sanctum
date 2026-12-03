import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * An optional, quiet focus timer. It keeps going when the workspace closes
 * and across a reload (it stores when it ends, not a countdown), and ends
 * with a soft chime. No streaks, no history, no scores.
 */
export interface FocusState {
  minutes: number;
  /** When the running session ends (ms since epoch), or null. */
  endsAt: number | null;
  /** Milliseconds left while paused, or null. */
  pausedLeft: number | null;
  set: (p: Partial<Omit<FocusState, 'set'>>) => void;
}

export const FOCUS_CHOICES = [15, 25, 45, 60];

export const useFocus = create<FocusState>()(
  persist(
    (set) => ({
      minutes: 25,
      endsAt: null,
      pausedLeft: null,
      set: (p) => set(p),
    }),
    { name: 'sanctum.focus', partialize: ({ minutes, endsAt, pausedLeft }) => ({ minutes, endsAt, pausedLeft }) },
  ),
);

export function startFocus(minutes = useFocus.getState().minutes, now = Date.now()) {
  useFocus.getState().set({ minutes, endsAt: now + minutes * 60_000, pausedLeft: null });
}

export function pauseFocus(now = Date.now()) {
  const { endsAt } = useFocus.getState();
  if (endsAt) useFocus.getState().set({ endsAt: null, pausedLeft: Math.max(0, endsAt - now) });
}

export function resumeFocus(now = Date.now()) {
  const { pausedLeft } = useFocus.getState();
  if (pausedLeft !== null) useFocus.getState().set({ endsAt: now + pausedLeft, pausedLeft: null });
}

export function stopFocus() {
  useFocus.getState().set({ endsAt: null, pausedLeft: null });
}

/** Milliseconds left, or null when no session is set. */
export function focusLeft(s: Pick<FocusState, 'endsAt' | 'pausedLeft'>, now = Date.now()): number | null {
  if (s.endsAt) return Math.max(0, s.endsAt - now);
  return s.pausedLeft;
}

export function formatLeft(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
