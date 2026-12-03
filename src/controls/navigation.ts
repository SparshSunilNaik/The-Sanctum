import * as THREE from 'three';
import { player, setPose, type Transition } from './player';
import { findPath, pathLength } from '../world/pathfinding';
import { EYE_HEIGHT, ROOM_BY_ID, roomAt, viewpointPose, type Pose, type RoomId, yawTowards, pitchTowards } from '../world/layout';
import { INTERACTABLE_BY_ID, type InteractableId } from '../world/interactables';
import { allObstacles, resolve } from '../world/collision';
import { PLAYER_RADIUS } from '../world/layout';
import { useSession } from '../state/session';
import { prefersReducedMotion } from '../state/motion';
import { saveLocation } from '../state/location';

/** Fade-to-black helper used instead of camera flights when motion is reduced. */
export async function fadeCut(to: Pose, onDone?: () => void) {
  const s = useSession.getState();
  s.set({ transitioning: true });
  document.documentElement.dataset.fade = 'out';
  await new Promise((r) => setTimeout(r, 260));
  player.transition = null;
  player.path = null;
  player.mode = 'walk';
  setPose(to);
  saveLocation();
  document.documentElement.dataset.fade = 'in';
  await new Promise((r) => setTimeout(r, 260));
  delete document.documentElement.dataset.fade;
  useSession.getState().set({ transitioning: false });
  onDone?.();
}

/**
 * Fly the camera from where it is to `to`, passing through doorways (or
 * through the `via` points, when given).
 */
export function flyTo(to: Pose, onDone?: () => void, via?: { x: number; z: number }[]) {
  if (prefersReducedMotion()) {
    void fadeCut(to, onDone);
    return;
  }
  const from = { ...player.pose };
  const pts = via
    ? [...via, { x: to.x, z: to.z }]
    : (findPath({ x: from.x, z: from.z }, { x: to.x, z: to.z }) ?? [{ x: to.x, z: to.z }]);
  const len = pathLength({ x: from.x, z: from.z }, pts);
  const v: THREE.Vector3[] = [new THREE.Vector3(from.x, from.y, from.z)];
  pts.forEach((p, i) => {
    const y = i === pts.length - 1 ? to.y : EYE_HEIGHT;
    v.push(new THREE.Vector3(p.x, y, p.z));
  });
  if (v.length === 2) v.splice(1, 0, v[0].clone().lerp(v[1], 0.5));
  const curve = new THREE.CatmullRomCurve3(v, false, 'centripetal', 0.5);
  const duration = Math.min(6, Math.max(1.4, len / 3.0 + 0.8));
  const t: Transition = { curve, duration, elapsed: 0, from, to, onDone };
  player.transition = t;
  player.path = null;
  player.mode = 'transition';
  useSession.getState().set({ transitioning: true });
}

export function goToRoom(id: RoomId) {
  const s = useSession.getState();
  s.set({ interaction: null, seated: null, dock: null });
  flyTo(viewpointPose(ROOM_BY_ID[id]));
}

function focusPose(id: InteractableId): Pose {
  const f = INTERACTABLE_BY_ID[id].focus;
  return {
    x: f.x,
    y: f.y,
    z: f.z,
    yaw: yawTowards(f.x, f.z, f.look[0], f.look[2]),
    pitch: pitchTowards(f.x, f.y, f.z, ...f.look),
  };
}

/**
 * Where the camera stood before walking up to an object, so closing the
 * object's interface takes you back there.
 */
let returnPose: Pose | null = null;

/** Walk up to an object and open its interface (or sit down). */
export function interact(id: InteractableId) {
  const item = INTERACTABLE_BY_ID[id];
  const s = useSession.getState();
  // Opening one object from another keeps the original place to return to.
  if (!s.interaction && !s.seated) returnPose = { ...player.pose };
  s.set({ dock: null, interaction: null, seated: null });
  flyTo(focusPose(id), () => {
    if (item.kind === 'seat') {
      player.mode = 'seated';
      useSession.getState().set({ seated: id });
    } else {
      useSession.getState().set({ interaction: id });
    }
  });
}

/**
 * Open an object's interface where you are, without walking there (used for
 * the quick links in the Rooms panel and full-screen spaces).
 */
export function openHere(id: InteractableId) {
  const s = useSession.getState();
  returnPose = null;
  s.set({ dock: null, seated: null, interaction: id });
}

/** Close the open interface and step back to where you were before. */
export function closeInteraction() {
  const s = useSession.getState();
  if (!s.interaction) return;
  s.set({ interaction: null });
  const back = returnPose;
  returnPose = null;
  if (back && player.mode !== 'transition') flyTo(back);
}

/** Forget the way back (e.g. when the owner walks off on their own). */
export function forgetReturn() {
  returnPose = null;
}

/** Leave a seat: step forward into free space and stand. */
export function standUp() {
  const s = useSession.getState();
  if (!s.seated) return;
  const p = player.pose;
  const fx = -Math.sin(p.yaw);
  const fz = -Math.cos(p.yaw);
  const target = resolve({ x: p.x + fx * 0.9, z: p.z + fz * 0.9 }, PLAYER_RADIUS + 0.02, allObstacles(), 8);
  s.set({ seated: null, relaxed: false });
  const back = returnPose;
  returnPose = null;
  // Stand up back where you came from, or simply step forward.
  flyTo(back ?? { x: target.x, y: EYE_HEIGHT, z: target.z, yaw: p.yaw, pitch: 0 });
}

/** Tap-to-walk: follow a path through doors, with collisions. */
export function walkTo(x: number, z: number) {
  if (player.mode === 'transition' || player.mode === 'seated') return false;
  if (!roomAt(x, z)) return false;
  const pts = findPath({ x: player.pose.x, z: player.pose.z }, { x, z });
  if (!pts) return false;
  player.path = pts;
  player.stuckTime = 0;
  player.mode = 'auto';
  return true;
}

export function cancelAuto() {
  if (player.mode === 'auto') {
    player.mode = 'walk';
    player.path = null;
  }
}
