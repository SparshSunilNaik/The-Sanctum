import type { Batcher } from '../../render/batcher';
import { ROOMS, WALLS, type RoomId } from '../../world/layout';
import { buildAllWallPieces } from '../../world/walls';
import { C } from './furniture';

const FLOOR_MATERIAL: Record<RoomId, string> = {
  living: 'oak',
  studio: 'concrete',
  study: 'oak',
  library: 'oak',
  workshop: 'concrete',
  bedroom: 'oak',
  terrace: 'deck',
};

const FLOOR_TINT: Partial<Record<RoomId, string>> = {
  library: '#b39a86',
  bedroom: '#f1e6da',
};

/**
 * Structural shell: walls, glazing, floors, ceilings, roof and plinth.
 * Opaque parts go into `b`; glass goes into `glass` so it can be drawn
 * last with transparency.
 */
export function buildArchitecture(b: Batcher, glass: Batcher) {
  // Walls.
  for (const p of buildAllWallPieces(WALLS)) {
    if (p.kind === 'glass' && !p.pane) {
      glazing(b, glass, p.cx, p.cz, p.sx, p.sz, p.sy, p.cy);
      continue;
    }
    if (p.pane) {
      glass.box('glass', [p.cx, p.cy, p.cz], [p.sx, p.sy, p.sz]);
      // Slim window frame.
      const alongX = p.sx > p.sz;
      const len = alongX ? p.sx : p.sz;
      const fr = (cx: number, cy: number, cz: number, l: number, h: number) =>
        b.box('metal', [cx, cy, cz], alongX ? [l, h, 0.08] : [0.08, h, l], { color: C.black });
      fr(p.cx, p.cy - p.sy / 2 + 0.025, p.cz, len, 0.05);
      fr(p.cx, p.cy + p.sy / 2 - 0.025, p.cz, len, 0.05);
      continue;
    }
    if (p.kind === 'rail') {
      glass.box('glass', [p.cx, p.cy, p.cz], [p.sx, p.sy, p.sz]);
      const alongX = p.sx > p.sz;
      b.box('metal', [p.cx, p.sy + 0.02, p.cz], alongX ? [p.sx, 0.04, 0.07] : [0.07, 0.04, p.sz], { color: C.black });
      b.box('metal', [p.cx, 0.04, p.cz], alongX ? [p.sx, 0.08, 0.1] : [0.1, 0.08, p.sz], { color: C.black });
      continue;
    }
    b.box(p.kind === 'stone' ? 'stone' : 'plaster', [p.cx, p.cy, p.cz], [p.sx, p.sy, p.sz]);
    // Exterior stone walls get a lime-plaster lining on the inside face.
    if (p.kind === 'stone') {
      const alongX = p.sx > p.sz;
      const t = alongX ? p.sz : p.sx;
      if (t > 0.25) {
        const c = alongX ? p.cz : p.cx;
        const inward = -Math.sign(c) * (t / 2 + 0.006);
        b.box(
          'plaster',
          alongX ? [p.cx, p.cy, p.cz + inward] : [p.cx + inward, p.cy, p.cz],
          alongX ? [p.sx, p.sy, 0.012] : [0.012, p.sy, p.sz],
          { color: '#efe8dd' },
        );
      }
    }
  }

  // Floors, ceilings and roofs.
  for (const room of ROOMS) {
    const r = room.bounds;
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) / 2;
    const cz = (r.minZ + r.maxZ) / 2;
    b.box(FLOOR_MATERIAL[room.id], [cx, -0.15, cz], [w, 0.3, d], { color: FLOOR_TINT[room.id] });
    if (room.outdoor) continue;
    if (room.id === 'living') {
      // Warm timber slat ceiling over the double-height living room.
      b.box('plaster', [cx, room.ceiling + 0.2, cz], [w, 0.4, d], { color: '#3a2e26' });
      for (let x = r.minX + 0.12; x < r.maxX; x += 0.16) {
        b.box('wood', [x, room.ceiling - 0.04, cz], [0.07, 0.08, d], { color: C.oak });
      }
      // Exposed beams.
      for (const bz of [-6, -2]) b.box('wood', [cx, room.ceiling - 0.2, bz], [w, 0.32, 0.22], { color: C.walnut });
    } else {
      b.box('plaster', [cx, room.ceiling + 0.15, cz], [w, 0.3, d], { color: '#f2ede6' });
    }
    // Roof slab with a thin dark fascia.
    b.box('metal', [cx, room.ceiling + 0.38, cz], [w + 0.02, 0.16, d + 0.02], { color: '#2a2a2b' });
  }

  // Deep roof overhang above the north glass, sheltering the terrace edge.
  b.box('metal', [0, 4.8 + 0.38, -9.6], [12.6, 0.16, 3.2], { color: '#2a2a2b' });
  b.box('wood', [0, 4.8 + 0.28, -9.6], [12.4, 0.04, 3.0], { color: C.oak });
  for (const x of [-6.1, 6.1]) b.box('metal', [x, 2.45, -11.1], [0.14, 4.9, 0.14], { color: C.black });
  b.block(-6.1, -11.1, 0.1, 0.1);
  b.block(6.1, -11.1, 0.1, 0.1);
  b.box('metal', [-11, 3.5, -8.7], [10.2, 0.12, 1.4], { color: '#2a2a2b' });
  b.box('metal', [11, 3.5, -8.7], [10.2, 0.12, 1.4], { color: '#2a2a2b' });

  // Stone plinth the house stands on, and the terrace cantilever.
  b.box('stone', [0, -0.8, 0], [33.2, 1.0, 16.9], { color: '#8a8278' });
  b.box('stone', [0, -1.5, -11.7], [24.4, 2.4, 7.0], { color: '#7c756c' });
  b.box('metal', [0, -0.32, -11.5], [24.2, 0.06, 7.2], { color: C.black });
  // Skirting boards make interiors read as finished.
  for (const room of ROOMS) {
    if (room.outdoor) continue;
    const r = room.bounds;
    const inset = 0.09;
    const sk = (x: number, z: number, sx: number, sz: number) => b.box('paint', [x, 0.04, z], [sx, 0.08, sz], { color: '#ded6c8' });
    sk((r.minX + r.maxX) / 2, r.maxZ - inset, r.maxX - r.minX, 0.02);
    sk(r.minX + inset, (r.minZ + r.maxZ) / 2, 0.02, r.maxZ - r.minZ);
    sk(r.maxX - inset, (r.minZ + r.maxZ) / 2, 0.02, r.maxZ - r.minZ);
  }
}

/** Floor-to-ceiling glazing with slim black mullions. */
function glazing(b: Batcher, glass: Batcher, cx: number, cz: number, sx: number, sz: number, h: number, cy: number) {
  const alongX = sx > sz;
  const len = alongX ? sx : sz;
  const panes = Math.max(1, Math.round(len / 2.2));
  const pw = len / panes;
  const start = (alongX ? cx : cz) - len / 2;
  const mull = (pos: number) => {
    const x = alongX ? pos : cx;
    const z = alongX ? cz : pos;
    b.box('metal', [x, cy, z], alongX ? [0.06, h, 0.14] : [0.14, h, 0.06], { color: C.black });
  };
  for (let i = 0; i <= panes; i++) mull(start + i * pw);
  // Head and sill profiles.
  b.box('metal', [cx, cy + h / 2 - 0.04, cz], alongX ? [len, 0.08, 0.14] : [0.14, 0.08, len], { color: C.black });
  b.box('metal', [cx, 0.03, cz], alongX ? [len, 0.06, 0.14] : [0.14, 0.06, len], { color: C.black });
  glass.box('glass', [cx, cy, cz], alongX ? [len, h, 0.02] : [0.02, h, len]);
}
