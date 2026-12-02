import * as THREE from 'three';
import type { Vec2 } from '../world/collision';
import { EYE_HEIGHT, type Pose } from '../world/layout';

/**
 * Mutable per-frame state for the camera and input. Kept outside React so
 * reading and writing it every frame never triggers re-renders.
 */

export type PlayerMode = 'walk' | 'auto' | 'transition' | 'seated';

export interface Transition {
  curve: THREE.CatmullRomCurve3;
  duration: number;
  elapsed: number;
  from: Pose;
  to: Pose;
  onDone?: () => void;
}

export const player = {
  pose: { x: 4.7, y: EYE_HEIGHT, z: -0.9, yaw: 0, pitch: 0 } as Pose,
  mode: 'walk' as PlayerMode,
  /** Waypoints for tap-to-walk. */
  path: null as Vec2[] | null,
  stuckTime: 0,
  transition: null as Transition | null,
  /** Seconds since the last movement, used to throttle saving. */
  dirty: false,
};

export const input = {
  /** Virtual joystick, -1..1 (x: strafe right, y: forward). */
  joyX: 0,
  joyY: 0,
  /** Accumulated look drag in CSS pixels since the last frame. */
  lookDX: 0,
  lookDY: 0,
  keys: new Set<string>(),
};

export function setPose(p: Pose) {
  player.pose = { ...p };
  player.dirty = true;
}

export const WALK_SPEED = 1.7;
export const MAX_PITCH = 1.2;

/** Smallest signed difference between two angles. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
