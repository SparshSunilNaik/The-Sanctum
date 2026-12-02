import { DOORS, ROOM_BY_ID, type RoomId, roomAt } from './layout';
import type { Vec2 } from './collision';

/** Breadth-first search over the room adjacency graph defined by doors. */
export function roomRoute(from: RoomId, to: RoomId): RoomId[] | null {
  if (from === to) return [from];
  const prev = new Map<RoomId, RoomId>();
  const queue: RoomId[] = [from];
  const seen = new Set<RoomId>([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    for (const d of DOORS) {
      const [a, b] = d.rooms;
      const next = a === cur ? b : b === cur ? a : null;
      if (!next || seen.has(next)) continue;
      seen.add(next);
      prev.set(next, cur);
      if (next === to) {
        const route: RoomId[] = [to];
        let n: RoomId = to;
        while (prev.has(n)) {
          n = prev.get(n)!;
          route.unshift(n);
        }
        return route;
      }
      queue.push(next);
    }
  }
  return null;
}

function doorBetween(a: RoomId, b: RoomId) {
  return DOORS.find((d) => (d.rooms[0] === a && d.rooms[1] === b) || (d.rooms[0] === b && d.rooms[1] === a));
}

/** Distance either side of a door used to line up before passing through. */
const APPROACH = 0.9;

/**
 * Waypoints from a start position to a target position. Each door crossing
 * contributes an approach point and an exit point so the path passes
 * squarely through the opening instead of clipping its frame.
 */
export function findPath(start: Vec2, target: Vec2): Vec2[] | null {
  const a = roomAt(start.x, start.z);
  const b = roomAt(target.x, target.z);
  if (!a || !b) return null;
  const route = roomRoute(a, b);
  if (!route) return null;
  const points: Vec2[] = [];
  for (let i = 0; i < route.length - 1; i++) {
    const door = doorBetween(route[i], route[i + 1])!;
    // Which side of the door is the current room on?
    const sign =
      door.normal === 'x'
        ? Math.sign(roomCentre(route[i]).x - door.x)
        : Math.sign(roomCentre(route[i]).z - door.z);
    if (door.normal === 'x') {
      points.push({ x: door.x + sign * APPROACH, z: door.z });
      points.push({ x: door.x - sign * APPROACH, z: door.z });
    } else {
      points.push({ x: door.x, z: door.z + sign * APPROACH });
      points.push({ x: door.x, z: door.z - sign * APPROACH });
    }
  }
  points.push({ x: target.x, z: target.z });
  return points;
}


function roomCentre(id: RoomId): Vec2 {
  const r = ROOM_BY_ID[id].bounds;
  return { x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 };
}

export function pathLength(start: Vec2, points: Vec2[]): number {
  let len = 0;
  let p = start;
  for (const q of points) {
    len += Math.hypot(q.x - p.x, q.z - p.z);
    p = q;
  }
  return len;
}
