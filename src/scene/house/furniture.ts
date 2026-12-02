import type { Batcher, V3 } from '../../render/batcher';
import { rng } from '../../world/noise';

/**
 * Furniture is built from simple parts in a local frame where the front of
 * each piece faces +z and it stands on y = 0.
 */

export const C = {
  walnut: '#6e4c36',
  oak: '#c19a72',
  ash: '#dcc7a4',
  ebony: '#3b2d24',
  cream: '#e6ded0',
  oatmeal: '#c9bda8',
  charcoal: '#4b4947',
  olive: '#717659',
  rust: '#9a5a3c',
  slate: '#5d6c7b',
  sand: '#d8c6a6',
  cognac: '#8b5631',
  black: '#1e1e1f',
  steel: '#8e9296',
  linen: '#efe9df',
  terracotta: '#a8634a',
  leafDark: '#3f5a37',
  leaf: '#5b7a45',
  soil: '#2e241b',
};

export function blob(b: Batcher, x: number, z: number, w: number, d: number, strength = 1) {
  b.plane('blob', [x, 0.012, z], w, d, { rot: [-Math.PI / 2, 0, 0], color: strength >= 1 ? '#ffffff' : '#bbbbbb' });
}

export function sofa(b: Batcher, w: number, fabric = C.cream, block = true) {
  const d = 1.0;
  b.rounded('fabric', [0, 0.27, 0.03], [w, 0.26, d - 0.1], 0.06, { color: fabric });
  // Seat cushions.
  const n = w > 2.4 ? 3 : 2;
  const cw = (w - 0.36) / n;
  for (let i = 0; i < n; i++) {
    b.rounded('fabric', [-w / 2 + 0.18 + cw / 2 + i * cw, 0.47, 0.1], [cw - 0.02, 0.16, 0.74], 0.06, { color: fabric });
  }
  // Back and arms.
  b.rounded('fabric', [0, 0.62, -0.38], [w, 0.62, 0.24], 0.08, { color: fabric });
  b.rounded('fabric', [-w / 2 + 0.09, 0.5, 0.03], [0.18, 0.4, d - 0.1], 0.07, { color: fabric });
  b.rounded('fabric', [w / 2 - 0.09, 0.5, 0.03], [0.18, 0.4, d - 0.1], 0.07, { color: fabric });
  // Back cushions and a couple of throw pillows.
  for (let i = 0; i < n; i++) {
    b.rounded('fabric', [-w / 2 + 0.18 + cw / 2 + i * cw, 0.78, -0.2], [cw - 0.04, 0.42, 0.16], 0.07, { color: fabric });
  }
  b.rounded('fabric', [-w / 2 + 0.42, 0.76, -0.06], [0.42, 0.38, 0.13], 0.06, { color: C.rust, rot: [0.25, 0.3, 0] });
  b.rounded('fabric', [w / 2 - 0.45, 0.76, -0.06], [0.42, 0.38, 0.13], 0.06, { color: C.olive, rot: [0.25, -0.25, 0] });
  // Plinth legs.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.cylinder('wood', [sx * (w / 2 - 0.12), 0.06, sz * 0.36], 0.025, 0.02, 0.12, 8, { color: C.walnut });
  }
  blob(b, 0, 0, w + 0.5, d + 0.5);
  if (block) b.block(0, 0, w / 2, d / 2);
}

export function armchair(b: Batcher, fabric = C.oatmeal, material: 'fabric' | 'leather' = 'fabric', block = true) {
  b.rounded(material, [0, 0.3, 0.02], [0.82, 0.22, 0.78], 0.06, { color: fabric });
  b.rounded(material, [0, 0.46, 0.08], [0.6, 0.14, 0.62], 0.06, { color: fabric });
  b.rounded(material, [0, 0.66, -0.32], [0.82, 0.62, 0.2], 0.08, { color: fabric, rot: [-0.12, 0, 0] });
  b.rounded(material, [-0.36, 0.52, 0.02], [0.12, 0.3, 0.74], 0.05, { color: fabric });
  b.rounded(material, [0.36, 0.52, 0.02], [0.12, 0.3, 0.74], 0.05, { color: fabric });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.cylinder('wood', [sx * 0.33, 0.1, sz * 0.3], 0.022, 0.016, 0.2, 8, { color: C.walnut, rot: [sz * 0.12, 0, -sx * 0.12] });
  }
  blob(b, 0, 0, 1.2, 1.15);
  if (block) b.block(0, 0, 0.41, 0.4);
}

export function table(b: Batcher, w: number, d: number, h: number, wood = C.walnut, legs: 'wood' | 'metal' = 'wood', block = true) {
  b.box('wood', [0, h - 0.025, 0], [w, 0.05, d], { color: wood });
  const lx = w / 2 - 0.08;
  const lz = d / 2 - 0.08;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (legs === 'wood') b.box('wood', [sx * lx, (h - 0.05) / 2, sz * lz], [0.05, h - 0.05, 0.05], { color: wood });
    else b.box('metal', [sx * lx, (h - 0.05) / 2, sz * lz], [0.03, h - 0.05, 0.03], { color: C.black });
  }
  blob(b, 0, 0, w + 0.4, d + 0.4, 0.8);
  if (block) b.block(0, 0, w / 2, d / 2);
}

export function coffeeTable(b: Batcher, w: number, d: number) {
  b.rounded('wood', [0, 0.36, 0], [w, 0.06, d], 0.02, { color: C.walnut });
  b.box('wood', [0, 0.12, 0], [w - 0.2, 0.03, d - 0.2], { color: C.walnut });
  for (const sx of [-1, 1]) b.box('metal', [sx * (w / 2 - 0.12), 0.17, 0], [0.04, 0.34, d - 0.12], { color: C.black });
  blob(b, 0, 0, w + 0.4, d + 0.4, 0.7);
  b.block(0, 0, w / 2, d / 2);
}

export function chair(b: Batcher, wood = C.oak, seat = C.charcoal) {
  b.box('wood', [0, 0.45, 0], [0.46, 0.04, 0.44], { color: wood });
  b.rounded('fabric', [0, 0.485, 0.01], [0.42, 0.04, 0.4], 0.015, { color: seat });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', [sx * 0.2, 0.22, sz * 0.19], [0.035, 0.44, 0.035], { color: wood });
  b.box('wood', [0, 0.82, -0.205], [0.44, 0.22, 0.03], { color: wood, rot: [-0.1, 0, 0] });
  for (const sx of [-1, 1]) b.box('wood', [sx * 0.2, 0.66, -0.2], [0.035, 0.42, 0.035], { color: wood });
  b.block(0, 0, 0.24, 0.23);
}

export function stool(b: Batcher, h = 0.68, wood = C.oak) {
  b.cylinder('wood', [0, h - 0.02, 0], 0.19, 0.19, 0.04, 20, { color: wood });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    b.cylinder('wood', [Math.cos(a) * 0.12, (h - 0.04) / 2, Math.sin(a) * 0.12], 0.016, 0.02, h - 0.04, 6, {
      color: wood,
      rot: [Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1],
    });
  }
  b.torus('metal', [0, 0.25, 0], 0.15, 0.008, Math.PI * 2, { rot: [Math.PI / 2, 0, 0], color: C.black });
}

export function floorLamp(b: Batcher, h = 1.6) {
  b.cylinder('metal', [0, 0.015, 0], 0.16, 0.17, 0.03, 20, { color: C.black });
  b.cylinder('brass', [0, h / 2, 0], 0.012, 0.012, h, 8);
  b.cylinder('glow', [0, h + 0.1, 0], 0.16, 0.22, 0.26, 20, { color: '#f4e7d2' });
}

export function tableLamp(b: Batcher, h = 0.45) {
  b.cylinder('ceramic', [0, 0.1, 0], 0.07, 0.09, 0.2, 16, { color: '#d8d0c2' });
  b.cylinder('brass', [0, 0.25, 0], 0.008, 0.008, 0.12, 6);
  b.cylinder('glow', [0, h - 0.06, 0], 0.09, 0.14, 0.17, 18, { color: '#f4e7d2' });
}

export function plant(b: Batcher, scale = 1, seed = 1, pot = C.terracotta) {
  const r = rng(seed);
  b.cylinder('ceramic', [0, 0.22 * scale, 0], 0.2 * scale, 0.15 * scale, 0.44 * scale, 18, { color: pot });
  b.cylinder('paint', [0, 0.43 * scale, 0], 0.18 * scale, 0.18 * scale, 0.02, 14, { color: C.soil });
  const leaves = 22;
  for (let i = 0; i < leaves; i++) {
    const a = r() * Math.PI * 2;
    const tilt = 0.3 + r() * 0.9;
    const hgt = (0.5 + r() * 1.0) * scale;
    const len = (0.28 + r() * 0.22) * scale;
    const x = Math.cos(a) * 0.06 * scale;
    const z = Math.sin(a) * 0.06 * scale;
    b.cylinder('wood', [x, 0.44 * scale + hgt / 2, z], 0.006, 0.008, hgt, 4, { color: '#55603c' });
    b.sphere('leaf', [x + Math.cos(a) * len * 0.4, 0.44 * scale + hgt, z + Math.sin(a) * len * 0.4], len * 0.5, {
      w: 6,
      h: 4,
      scale: [1, 0.12, 0.55],
      rot: [0, -a, tilt * 0.5],
      color: r() < 0.5 ? C.leaf : C.leafDark,
    });
  }
  blob(b, 0, 0, 0.7 * scale, 0.7 * scale, 0.8);
  b.block(0, 0, 0.2 * scale, 0.2 * scale);
}

/** Books along a shelf from x0 to x1 (local), resting on y. Returns nothing. */
export function books(b: Batcher, x0: number, x1: number, y: number, z: number, depth: number, maxH: number, seed: number) {
  const r = rng(seed);
  const palette = ['#7c3b2c', '#33465a', '#5d6a4a', '#b49a6d', '#2e2b28', '#8c7b62', '#6f4a5a', '#c8b89a', '#40504f', '#9a6b3f'];
  let x = x0;
  while (x < x1 - 0.03) {
    if (r() < 0.08) {
      x += 0.05 + r() * 0.12; // a gap
      continue;
    }
    const t = 0.02 + r() * 0.035;
    if (x + t > x1) break;
    const h = maxH * (0.62 + r() * 0.36);
    const d = depth * (0.7 + r() * 0.28);
    const lean = r() < 0.06 ? 0.2 : 0;
    b.box('paint', [x + t / 2, y + h / 2, z], [t, h, d], { color: palette[Math.floor(r() * palette.length)], rot: [0, 0, lean] });
    x += t + 0.002;
  }
}

/** Open bookcase: width along x, depth along z, back at z = -d/2. */
export function bookcase(b: Batcher, w: number, h: number, d: number, seed: number, wood = C.walnut, shelves = 6, fill = 0.9) {
  const r = rng(seed);
  b.box('wood', [-w / 2 + 0.02, h / 2, 0], [0.04, h, d], { color: wood });
  b.box('wood', [w / 2 - 0.02, h / 2, 0], [0.04, h, d], { color: wood });
  b.box('wood', [0, h / 2, -d / 2 + 0.01], [w, h, 0.02], { color: '#4a3527' });
  const sh = (h - 0.1) / shelves;
  const bays = Math.max(1, Math.round(w / 0.9));
  const bw = w / bays;
  for (let i = 1; i < bays; i++) b.box('wood', [-w / 2 + i * bw, h / 2, 0], [0.03, h, d], { color: wood });
  for (let s = 0; s <= shelves; s++) {
    const y = 0.05 + s * sh;
    b.box('wood', [0, y, 0], [w, 0.03, d], { color: wood });
    if (s === shelves) break;
    for (let bay = 0; bay < bays; bay++) {
      if (r() > fill) continue;
      const bx0 = -w / 2 + bay * bw + 0.04;
      const bx1 = bx0 + bw - 0.07;
      if (r() < 0.2) {
        // An object instead of a full run of books.
        books(b, bx0, bx0 + (bx1 - bx0) * 0.5, y + 0.015, 0.01, d - 0.06, sh - 0.08, seed * 31 + s * 7 + bay);
        b.sphere('ceramic', [bx1 - 0.12, y + 0.1, 0], 0.08, { color: r() < 0.5 ? '#d7cfc2' : '#5d6a6a', scale: [1, 1.3, 1] });
      } else {
        books(b, bx0, bx1, y + 0.015, 0.01, d - 0.06, sh - 0.08, seed * 31 + s * 7 + bay);
      }
    }
  }
  b.block(0, 0, w / 2, d / 2);
}

export function rug(b: Batcher, x: number, z: number, w: number, d: number, base: string, border: string) {
  b.box('fabric', [x, 0.006, z], [w, 0.012, d], { color: base, uv: 0.6 });
  const t = 0.07;
  const inset = 0.18;
  b.box('fabric', [x, 0.0125, z - d / 2 + inset], [w - inset * 2, 0.002, t], { color: border });
  b.box('fabric', [x, 0.0125, z + d / 2 - inset], [w - inset * 2, 0.002, t], { color: border });
  b.box('fabric', [x - w / 2 + inset, 0.0125, z], [t, 0.002, d - inset * 2], { color: border });
  b.box('fabric', [x + w / 2 - inset, 0.0125, z], [t, 0.002, d - inset * 2], { color: border });
}

export function stackOfBooks(b: Batcher, pos: V3, n: number, seed: number) {
  const r = rng(seed);
  const colors = ['#7c3b2c', '#33465a', '#c8b89a', '#5d6a4a', '#2e2b28'];
  let y = pos[1];
  for (let i = 0; i < n; i++) {
    const t = 0.03 + r() * 0.03;
    b.box('paint', [pos[0], y + t / 2, pos[2]], [0.24 + r() * 0.06, t, 0.17 + r() * 0.04], {
      color: colors[Math.floor(r() * colors.length)],
      rot: [0, (r() - 0.5) * 0.4, 0],
    });
    y += t;
  }
}

export function mug(b: Batcher, pos: V3, color = '#e9e4da') {
  b.cylinder('ceramic', [pos[0], pos[1] + 0.05, pos[2]], 0.04, 0.036, 0.1, 14, { color });
  b.torus('ceramic', [pos[0] + 0.045, pos[1] + 0.05, pos[2]], 0.025, 0.007, Math.PI * 2, { color });
}

export function candle(b: Batcher, pos: V3, h = 0.12) {
  b.cylinder('ceramic', [pos[0], pos[1] + h / 2, pos[2]], 0.035, 0.035, h, 12, { color: '#efe6d6' });
  b.sphere('glow', [pos[0], pos[1] + h + 0.02, pos[2]], 0.012, { w: 6, h: 6, scale: [1, 1.8, 1], color: '#ffd08a' });
}

/** Framed artwork placeholder; the image itself is a separate textured mesh. */
export function frame(b: Batcher, pos: V3, w: number, h: number, rotY: number, color = C.ebony) {
  b.group(pos, rotY, () => {
    const t = 0.035;
    b.box('wood', [0, h / 2 + t / 2, 0], [w + t * 2, t, 0.04], { color });
    b.box('wood', [0, -h / 2 - t / 2, 0], [w + t * 2, t, 0.04], { color });
    b.box('wood', [-w / 2 - t / 2, 0, 0], [t, h, 0.04], { color });
    b.box('wood', [w / 2 + t / 2, 0, 0], [t, h, 0.04], { color });
  });
}
