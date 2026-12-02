import { WALLS, PLAYER_RADIUS } from './layout';
import { buildAllWallPieces } from './walls';

/** A rectangle on the floor plan, optionally rotated about its centre. */
export interface Obstacle {
  cx: number;
  cz: number;
  /** Half extents in the obstacle's local frame. */
  hx: number;
  hz: number;
  /** Rotation about +y in radians (same convention as three.js rotation.y). */
  rot?: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

/**
 * Push a circle out of one obstacle. Returns the corrected position, or null
 * if the circle does not intersect it.
 */
export function pushOut(p: Vec2, r: number, o: Obstacle): Vec2 | null {
  const rot = o.rot ?? 0;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // World -> local (inverse rotation about y). three.js rotation.y maps local (x,z) to world
  // (x*c + z*s, -x*s + z*c), so the inverse is (x*c - z*s, x*s + z*c).
  const dx = p.x - o.cx;
  const dz = p.z - o.cz;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const qx = Math.max(-o.hx, Math.min(o.hx, lx));
  const qz = Math.max(-o.hz, Math.min(o.hz, lz));
  let nx = lx - qx;
  let nz = lz - qz;
  const d2 = nx * nx + nz * nz;
  if (d2 >= r * r) return null;
  let rx: number;
  let rz: number;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    nx /= d;
    nz /= d;
    rx = qx + nx * r;
    rz = qz + nz * r;
  } else {
    // Centre is inside the rectangle: leave along the shallowest axis.
    const px = o.hx - Math.abs(lx);
    const pz = o.hz - Math.abs(lz);
    if (px < pz) {
      rx = Math.sign(lx || 1) * (o.hx + r);
      rz = lz;
    } else {
      rx = lx;
      rz = Math.sign(lz || 1) * (o.hz + r);
    }
  }
  // Local -> world.
  return { x: o.cx + rx * c + rz * s, z: o.cz - rx * s + rz * c };
}

/** Resolve a circle against all obstacles with a few relaxation passes. */
export function resolve(p: Vec2, r: number, obstacles: Obstacle[], passes = 4): Vec2 {
  let cur = { x: p.x, z: p.z };
  for (let i = 0; i < passes; i++) {
    let moved = false;
    for (const o of obstacles) {
      const next = pushOut(cur, r, o);
      if (next) {
        cur = next;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return cur;
}

/**
 * Move from `from` by (dx, dz), sliding along obstacles. The move is
 * sub-stepped so fast motion cannot tunnel through thin glass.
 */
export function moveWithCollisions(from: Vec2, dx: number, dz: number, obstacles: Obstacle[], r = PLAYER_RADIUS): Vec2 {
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / (r * 0.5)));
  let cur = { x: from.x, z: from.z };
  for (let i = 0; i < steps; i++) {
    cur = resolve({ x: cur.x + dx / steps, z: cur.z + dz / steps }, r, obstacles);
  }
  return cur;
}

/** True if a circle at p overlaps any obstacle. */
export function collides(p: Vec2, r: number, obstacles: Obstacle[]): boolean {
  return obstacles.some((o) => pushOut(p, r, o) !== null);
}

/** Wall obstacles derived from the architectural plan. */
export function wallObstacles(): Obstacle[] {
  return buildAllWallPieces(WALLS)
    .filter((p) => p.solid)
    .map((p) => ({ cx: p.cx, cz: p.cz, hx: Math.max(p.sx / 2, 0.04), hz: Math.max(p.sz / 2, 0.04) }));
}

/** Furniture registry: room builders add their footprints here. */
const furniture: Obstacle[] = [];

export function registerObstacle(o: Obstacle) {
  furniture.push(o);
}

export function clearFurnitureObstacles() {
  furniture.length = 0;
}

let cachedWalls: Obstacle[] | null = null;

export function allObstacles(): Obstacle[] {
  if (!cachedWalls) cachedWalls = wallObstacles();
  return furniture.length ? cachedWalls.concat(furniture) : cachedWalls;
}
