import { create } from 'zustand';
import type { RoomId } from '../world/layout';
import type { InteractableId } from '../world/interactables';

export type DockPanel = 'rooms' | 'atmosphere' | 'sound' | 'settings' | null;

interface SessionStore {
  entered: boolean;
  room: RoomId | null;
  dock: DockPanel;
  interaction: InteractableId | null;
  seated: InteractableId | null;
  /** Closest interactable in view, offered as a touch-friendly prompt. */
  nearby: InteractableId | null;
  transitioning: boolean;
  musicPlaying: boolean;
  musicMood: number;
  toast: string | null;
  /** Resolved quality tier currently rendering. */
  tier: 'low' | 'medium' | 'high';
  /** Bumped when the latest sketch page changes so the 3D desk can refresh. */
  sketchVersion: number;
  /** Rest mode: the interface steps aside entirely. */
  relaxed: boolean;
  /** A memory shown up close (its id). */
  memoryFocus: string | null;
  /** The memory wall's full-screen arranging mode. */
  arranging: boolean;
  /** Time of the last tap while resting (briefly shows the way back). */
  relaxNudge: number;
  set: (patch: Partial<Omit<SessionStore, 'set' | 'notify'>>) => void;
  notify: (msg: string) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useSession = create<SessionStore>((set) => ({
  entered: false,
  room: null,
  dock: null,
  interaction: null,
  seated: null,
  nearby: null,
  transitioning: false,
  musicPlaying: false,
  musicMood: 0,
  toast: null,
  tier: 'medium',
  sketchVersion: 0,
  relaxed: false,
  memoryFocus: null,
  arranging: false,
  relaxNudge: 0,
  set: (patch) => set(patch),
  notify: (msg) => {
    clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => set({ toast: null }), 3200);
  },
}));

/** Interactions that cover the whole screen: the house stops drawing behind them. */
export const FULLSCREEN_INTERACTIONS = new Set<InteractableId>(['sketchbook', 'journal', 'computer']);

export function isFullscreenInteraction(id: InteractableId | null): boolean {
  return !!id && FULLSCREEN_INTERACTIONS.has(id);
}
