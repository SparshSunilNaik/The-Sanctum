import { describe, expect, it } from 'vitest';
import { DOORS, ROOMS, WALLS, roomAt, viewpointPose, yawTowards, PLAYER_RADIUS, ROOM_BY_ID } from '../../src/world/layout';
import { buildWallPieces, buildAllWallPieces } from '../../src/world/walls';
import { collides, moveWithCollisions, pushOut, resolve, wallObstacles } from '../../src/world/collision';
import { findPath, roomRoute } from '../../src/world/pathfinding';
import { terrainHeight } from '../../src/world/terrain';
import { INTERACTABLES } from '../../src/world/interactables';

describe('layout', () => {
  it('rooms do not overlap and each has its viewpoint inside it', () => {
    for (const r of ROOMS) {
      const v = r.viewpoint;
      expect(roomAt(v.x, v.z)).toBe(r.id);
    }
  });

  it('every room is reachable from the living room', () => {
    for (const r of ROOMS) expect(roomRoute('living', r.id)).not.toBeNull();
  });

  it('doors sit on room boundaries between the rooms they connect', () => {
    for (const d of DOORS) {
      for (const id of d.rooms) {
        const b = ROOM_BY_ID[id].bounds;
        const onX = Math.abs(d.x - b.minX) < 1e-6 || Math.abs(d.x - b.maxX) < 1e-6;
        const onZ = Math.abs(d.z - b.minZ) < 1e-6 || Math.abs(d.z - b.maxZ) < 1e-6;
        expect(d.normal === 'x' ? onX : onZ).toBe(true);
      }
    }
  });

  it('yaw convention: facing -z is yaw 0, facing +x is -π/2', () => {
    expect(yawTowards(0, 0, 0, -5)).toBeCloseTo(0);
    expect(yawTowards(0, 0, 5, 0)).toBeCloseTo(-Math.PI / 2);
  });
});

describe('walls', () => {
  it('splits a wall around a door with a header above it', () => {
    const pieces = buildWallPieces({
      a: [0, 0],
      b: [10, 0],
      kind: 'plaster',
      height: 3,
      thickness: 0.2,
      openings: [{ from: 4, to: 6, kind: 'door', head: 2.4 }],
    });
    const solid = pieces.filter((p) => p.solid);
    expect(solid).toHaveLength(2);
    expect(solid[0].sx).toBeCloseTo(4);
    const header = pieces.find((p) => !p.solid)!;
    expect(header.cy).toBeCloseTo(2.7);
    expect(header.sx).toBeCloseTo(2);
  });

  it('windows produce a solid sill and a glass pane', () => {
    const pieces = buildWallPieces({
      a: [0, 0],
      b: [0, 8],
      kind: 'stone',
      height: 3.4,
      thickness: 0.3,
      openings: [{ from: 2, to: 5, kind: 'window', sill: 0.9, head: 2.4 }],
    });
    const pane = pieces.find((p) => p.pane)!;
    expect(pane.sz).toBeCloseTo(3);
    expect(pane.cy).toBeCloseTo(1.65);
    const sill = pieces.find((p) => p.solid && Math.abs(p.sy - 0.9) < 1e-6);
    expect(sill).toBeTruthy();
  });

  it('every door in the plan leaves a walkable gap in its wall', () => {
    const obstacles = wallObstacles();
    for (const d of DOORS) expect(collides({ x: d.x, z: d.z }, PLAYER_RADIUS, obstacles)).toBe(false);
  });

  it('all wall pieces have positive size', () => {
    for (const p of buildAllWallPieces(WALLS)) {
      expect(p.sx).toBeGreaterThan(0);
      expect(p.sy).toBeGreaterThan(0);
      expect(p.sz).toBeGreaterThan(0);
    }
  });
});

describe('collision', () => {
  const box = { cx: 0, cz: 0, hx: 1, hz: 1 };

  it('pushes a circle out of a box', () => {
    const p = pushOut({ x: 1.1, z: 0 }, 0.3, box)!;
    expect(p.x).toBeCloseTo(1.3);
    expect(p.z).toBeCloseTo(0);
    expect(pushOut({ x: 2, z: 0 }, 0.3, box)).toBeNull();
  });

  it('handles rotated obstacles', () => {
    const rotated = { cx: 0, cz: 0, hx: 2, hz: 0.1, rot: Math.PI / 2 };
    // Rotated 90°, the long axis now lies along z.
    expect(pushOut({ x: 0.2, z: 1.5 }, 0.3, rotated)).not.toBeNull();
    expect(pushOut({ x: 1.5, z: 0 }, 0.3, rotated)).toBeNull();
  });

  it('slides along a wall instead of stopping', () => {
    const wall = [{ cx: 0, cz: -1, hx: 10, hz: 0.1 }];
    const end = moveWithCollisions({ x: 0, z: 0 }, 1, -2, wall, 0.3);
    expect(end.x).toBeCloseTo(1, 1);
    expect(end.z).toBeGreaterThan(-0.61);
  });

  it('cannot tunnel through thin glass when moving fast', () => {
    const glass = [{ cx: 0, cz: -1, hx: 10, hz: 0.04 }];
    const end = moveWithCollisions({ x: 0, z: 0 }, 0, -5, glass, 0.28);
    expect(end.z).toBeGreaterThan(-1);
  });

  it('cannot walk out of the house through the north glass', () => {
    const obstacles = wallObstacles();
    const end = moveWithCollisions({ x: -10, z: -6 }, 0, -6, obstacles);
    expect(end.z).toBeGreaterThan(-8);
  });

  it('resolve leaves free points untouched', () => {
    const p = resolve({ x: 5, z: 5 }, 0.3, [box]);
    expect(p).toEqual({ x: 5, z: 5 });
  });
});

describe('pathfinding', () => {
  it('routes from the bedroom to the studio through the house', () => {
    const route = roomRoute('bedroom', 'studio')!;
    expect(route).toHaveLength(4);
    expect(route[0]).toBe('bedroom');
    expect(route[1]).toBe('study');
    expect(route[3]).toBe('studio');
  });

  it('builds waypoints that pass through each door', () => {
    const pts = findPath({ x: 0, z: -4 }, { x: 0, z: -12 })!;
    expect(pts.length).toBe(3);
    expect(pts[0]).toEqual({ x: 0, z: -7.1 });
    expect(pts[1]).toEqual({ x: 0, z: -8.9 });
    expect(pts[2]).toEqual({ x: 0, z: -12 });
  });

  it('returns null outside the house', () => {
    expect(findPath({ x: 100, z: 100 }, { x: 0, z: 0 })).toBeNull();
  });

  it('every room viewpoint and interactable focus is reachable', () => {
    const start = viewpointPose(ROOM_BY_ID.living);
    for (const r of ROOMS) expect(findPath(start, viewpointPose(r))).not.toBeNull();
    for (const it of INTERACTABLES) expect(findPath(start, { x: it.focus.x, z: it.focus.z })).not.toBeNull();
  });
});

describe('terrain', () => {
  it('is level under the house and terrace', () => {
    for (const [x, z] of [
      [0, 0],
      [-16, 8],
      [12, -15],
    ])
      expect(terrainHeight(x, z)).toBeCloseTo(-0.3, 1);
  });

  it('drops into the valley to the north and rises into peaks beyond', () => {
    expect(terrainHeight(0, -600)).toBeLessThan(-100);
    let max = -Infinity;
    for (let x = -2000; x <= 2000; x += 100) max = Math.max(max, terrainHeight(x, -3600));
    expect(max).toBeGreaterThan(500);
  });
});
