import type { WallDef, WallKind } from './layout';

/** An axis-aligned box: centre and full size. */
export interface Box3D {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
}

export interface WallPiece extends Box3D {
  kind: WallKind;
  /** True for parts that block walking (full-height or sill-height pieces at floor level). */
  solid: boolean;
  /** Glass infill inside a window opening of a stone/plaster wall. */
  pane?: boolean;
}

/**
 * Split a wall definition into boxes around its openings: solid segments,
 * headers above doors and windows, sills below windows, and glass panes in
 * window openings.
 */
export function buildWallPieces(wall: WallDef): WallPiece[] {
  const [ax, az] = wall.a;
  const [bx, bz] = wall.b;
  const alongX = Math.abs(bx - ax) >= Math.abs(bz - az);
  const length = alongX ? Math.abs(bx - ax) : Math.abs(bz - az);
  const dir = alongX ? Math.sign(bx - ax) : Math.sign(bz - az);
  const pieces: WallPiece[] = [];

  const box = (s: number, e: number, y0: number, y1: number, extra: Partial<WallPiece> = {}) => {
    if (e - s <= 1e-4 || y1 - y0 <= 1e-4) return;
    const mid = (s + e) / 2;
    const len = e - s;
    const cx = alongX ? ax + dir * mid : ax;
    const cz = alongX ? az : az + dir * mid;
    pieces.push({
      cx,
      cy: (y0 + y1) / 2,
      cz,
      sx: alongX ? len : wall.thickness,
      sy: y1 - y0,
      sz: alongX ? wall.thickness : len,
      kind: wall.kind,
      solid: y0 < 0.5,
      ...extra,
    });
  };

  const openings = [...(wall.openings ?? [])].sort((p, q) => p.from - q.from);
  let cursor = 0;
  for (const o of openings) {
    const from = Math.max(0, o.from);
    const to = Math.min(length, o.to);
    box(cursor, from, 0, wall.height);
    const head = o.head ?? 2.4;
    box(from, to, head, wall.height);
    if (o.kind === 'window') {
      const sill = o.sill ?? 0.9;
      // The sill is low but still blocks walking.
      box(from, to, 0, sill, { solid: true });
      box(from, to, sill, head, {
        kind: 'glass',
        pane: true,
        solid: false,
        ...(alongX ? { sz: 0.04 } : { sx: 0.04 }),
      });
    }
    cursor = to;
  }
  box(cursor, length, 0, wall.height);
  return pieces;
}

export function buildAllWallPieces(walls: WallDef[]): WallPiece[] {
  return walls.flatMap(buildWallPieces);
}
