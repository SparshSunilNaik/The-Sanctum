import { kvGet, kvSet } from '../data/db';
import { player, setPose } from '../controls/player';
import { EYE_HEIGHT, ROOM_BY_ID, roomAt, viewpointPose, type RoomId } from '../world/layout';
import { useSession } from './session';

interface SavedLocation {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  room: RoomId | null;
}

let restored: RoomId | null = null;

export const restoredRoom = () => restored;

/** Put the camera where the owner last stood, or in the living room on a first visit. */
export async function restoreLocation() {
  let saved: SavedLocation | undefined;
  try {
    saved = await kvGet<SavedLocation>('location');
  } catch {
    saved = undefined;
  }
  const valid =
    saved &&
    [saved.x, saved.z, saved.yaw, saved.pitch].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    roomAt(saved.x, saved.z);
  if (saved && valid) {
    setPose({ x: saved.x, y: EYE_HEIGHT, z: saved.z, yaw: saved.yaw, pitch: Math.max(-0.6, Math.min(0.6, saved.pitch)) });
    restored = roomAt(saved.x, saved.z);
  } else {
    setPose(viewpointPose(ROOM_BY_ID.living));
  }
  player.dirty = false;
  useSession.getState().set({ room: roomAt(player.pose.x, player.pose.z) });
}

/** Write where the owner is standing now. */
export function saveLocation() {
  const p = player.pose;
  player.dirty = false;
  kvSet('location', { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch, room: roomAt(p.x, p.z) }).catch(() => undefined);
}

if (typeof window !== 'undefined') {
  // Leaving the app (home screen, app switcher, closing the tab) saves at once.
  window.addEventListener('pagehide', () => saveLocation());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveLocation();
  });
}
