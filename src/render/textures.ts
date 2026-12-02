import * as THREE from 'three';
import { rng } from '../world/noise';

/**
 * Procedural textures painted on canvases at start-up. They avoid shipping
 * large image files, are entirely original, and scale with the quality tier.
 */

function canvas(size: number, h = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTexture(c: HTMLCanvasElement, srgb = true, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function hsl(h: number, s: number, l: number, a = 1) {
  return `hsla(${h}, ${s}%, ${l}%, ${a})`;
}

/** Soft low-frequency blotches for natural variation. */
function blotches(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, color: string, alpha: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = (0.05 + r() * 0.2) * w;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, color.replace('ALPHA', String(alpha * r())));
    g.addColorStop(1, color.replace('ALPHA', '0'));
    ctx.fillStyle = g;
    // Draw with wrap so the texture tiles seamlessly.
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      ctx.restore();
    }
  }
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, dark: number, light: number) {
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? `rgba(0,0,0,${r() * dark})` : `rgba(255,255,255,${r() * light})`;
    ctx.fillStyle = v;
    const s = 1 + r() * 2;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

function grainLines(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: () => number,
  count: number,
  alpha: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let i = 0; i < count; i++) {
    const gy = y + r() * h;
    const amp = r() * h * 0.06;
    const freq = 0.5 + r() * 3;
    ctx.strokeStyle = r() < 0.6 ? `rgba(40,22,10,${alpha * (0.3 + r())})` : `rgba(255,235,200,${alpha * 0.5 * r()})`;
    ctx.lineWidth = 0.5 + r() * 1.6;
    ctx.beginPath();
    for (let sx = 0; sx <= w; sx += 6) {
      const yy = gy + Math.sin((sx / w) * Math.PI * freq + i) * amp;
      if (sx === 0) ctx.moveTo(x + sx, yy);
      else ctx.lineTo(x + sx, yy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Wide-plank oak flooring. One texture repeat = 3 m. */
export function oakFloor(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(11);
  const rows = 14; // ~21 cm planks over 3 m
  const ph = size / rows;
  for (let row = 0; row < rows; row++) {
    let x = -r() * size;
    while (x < size) {
      const len = size * (0.35 + r() * 0.45);
      const l = 52 + r() * 10;
      const base = hsl(30 + r() * 6, 30 + r() * 12, l * 0.62);
      ctx.fillStyle = base;
      const draw = (ox: number) => {
        ctx.fillRect(ox + x, row * ph, len, ph);
        grainLines(ctx, ox + x, row * ph, len, ph, r, 10, 0.12);
      };
      draw(0);
      if (x + len > size) draw(-size);
      ctx.fillStyle = 'rgba(30,18,8,0.55)';
      ctx.fillRect(x + len - 1, row * ph, 1.5, ph);
      if (x + len > size) ctx.fillRect(x + len - size - 1, row * ph, 1.5, ph);
      x += len;
    }
    ctx.fillStyle = 'rgba(25,14,6,0.6)';
    ctx.fillRect(0, row * ph, size, 1.2);
  }
  blotches(ctx, size, size, r, 10, 'rgba(255,230,190,ALPHA)', 0.08);
  return toTexture(c);
}

/** Generic wood grain for furniture; tinted per piece with vertex colours. One repeat = 1 m. */
export function woodGrain(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(23);
  ctx.fillStyle = '#d9c3a5';
  ctx.fillRect(0, 0, size, size);
  grainLines(ctx, 0, 0, size, size, r, 120, 0.12);
  blotches(ctx, size, size, r, 8, 'rgba(120,80,40,ALPHA)', 0.12);
  return toTexture(c);
}

/** Exterior dry-stone / ashlar cladding. One repeat = 2.4 m. */
export function stoneWall(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(5);
  ctx.fillStyle = '#5b554d';
  ctx.fillRect(0, 0, size, size);
  let y = 0;
  while (y < size) {
    const ch = size * (0.06 + r() * 0.06);
    const rowH = Math.min(ch, size - y);
    let x = -r() * size * 0.2;
    while (x < size) {
      const cw = size * (0.12 + r() * 0.22);
      const l = 58 + r() * 18;
      const hue = 28 + r() * 14;
      ctx.fillStyle = hsl(hue, 6 + r() * 8, l);
      const gap = size * 0.004;
      const rr = size * 0.006;
      const drawStone = (ox: number) => {
        ctx.beginPath();
        ctx.roundRect(ox + x + gap, y + gap, cw - gap * 2, rowH - gap * 2, rr);
        ctx.fill();
      };
      drawStone(0);
      if (x + cw > size) drawStone(-size);
      if (x < 0) drawStone(size);
      x += cw;
    }
    y += rowH;
  }
  speckle(ctx, size, size, r, size * 30, 0.25, 0.15);
  blotches(ctx, size, size, r, 16, 'rgba(40,36,30,ALPHA)', 0.2);
  return toTexture(c);
}

/** Smooth lime plaster. One repeat = 2 m. */
export function plaster(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(9);
  ctx.fillStyle = '#ebe5db';
  ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, size, r, 30, 'rgba(160,140,115,ALPHA)', 0.08);
  blotches(ctx, size, size, r, 20, 'rgba(255,255,255,ALPHA)', 0.12);
  speckle(ctx, size, size, r, size * 6, 0.05, 0.05);
  return toTexture(c);
}

/** Polished concrete. One repeat = 3 m. */
export function concrete(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(41);
  ctx.fillStyle = '#a7a39c';
  ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, size, r, 40, 'rgba(70,66,60,ALPHA)', 0.12);
  blotches(ctx, size, size, r, 25, 'rgba(230,225,215,ALPHA)', 0.12);
  speckle(ctx, size, size, r, size * 20, 0.2, 0.15);
  ctx.strokeStyle = 'rgba(60,58,54,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  return toTexture(c);
}

/** Thermally modified timber decking. One repeat = 2 m. */
export function decking(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(77);
  const boards = 14;
  const bw = size / boards;
  for (let i = 0; i < boards; i++) {
    ctx.fillStyle = hsl(26 + r() * 6, 22 + r() * 10, 30 + r() * 8);
    ctx.fillRect(i * bw, 0, bw, size);
    ctx.save();
    ctx.translate(i * bw + bw, 0);
    ctx.rotate(Math.PI / 2);
    grainLines(ctx, 0, 0, size, bw, r, 6, 0.18);
    ctx.restore();
    ctx.fillStyle = 'rgba(10,6,3,0.85)';
    ctx.fillRect(i * bw, 0, 2, size);
  }
  return toTexture(c);
}

/** Fine woven fabric, near white; tinted with vertex colours. One repeat = 0.5 m. */
export function weave(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(3);
  ctx.fillStyle = '#e9e6e1';
  ctx.fillRect(0, 0, size, size);
  const step = size / 128;
  for (let i = 0; i < 128; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
    ctx.fillRect(i * step, 0, step * 0.5, size);
    ctx.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.04})`;
    ctx.fillRect(0, i * step, size, step * 0.5);
  }
  speckle(ctx, size, size, r, size * 4, 0.08, 0.1);
  return toTexture(c);
}

/** A hand-knotted rug with a quiet border. Mapped 0..1 across the rug. */
export function rug(size: number, base: string, accent: string, seed = 1): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  blotches(ctx, size, size, r, 30, 'rgba(0,0,0,ALPHA)', 0.06);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = size * 0.012;
  ctx.strokeRect(size * 0.05, size * 0.05, size * 0.9, size * 0.9);
  ctx.lineWidth = size * 0.004;
  ctx.strokeRect(size * 0.075, size * 0.075, size * 0.85, size * 0.85);
  ctx.globalAlpha = 1;
  speckle(ctx, size, size, r, size * 40, 0.12, 0.08);
  return toTexture(c, true, false);
}

/** Abstract mountain painting for walls and the easel. */
export function painting(w: number, h: number, seed: number, palette: string[]): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  const r = rng(seed);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, palette[0]);
  sky.addColorStop(1, palette[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Sun.
  ctx.fillStyle = palette[4] ?? 'rgba(255,230,200,0.8)';
  ctx.beginPath();
  ctx.arc(w * (0.25 + r() * 0.5), h * (0.25 + r() * 0.15), h * 0.07, 0, Math.PI * 2);
  ctx.fill();
  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = palette[2 + (layer % 2)];
    ctx.globalAlpha = 0.45 + layer * 0.17;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const base = h * (0.45 + layer * 0.12);
    for (let x = 0; x <= w; x += w / 24) {
      const y = base - Math.abs(Math.sin(x / w * (3 + layer) + layer * 2 + r())) * h * (0.22 - layer * 0.04) - r() * h * 0.02;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  speckle(ctx, w, h, r, w * h * 0.02, 0.12, 0.12);
  return toTexture(c, true, false);
}

/** Engineering drawing on blueprint paper. */
export function blueprint(w: number, h: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  const r = rng(99);
  ctx.fillStyle = '#1f3a5c';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(200,220,255,0.12)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += w / 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += w / 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(225,235,255,0.75)';
  ctx.lineWidth = 2;
  // A gear and a few dimensioned parts.
  const gx = w * 0.3;
  const gy = h * 0.5;
  const gr = h * 0.28;
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const tooth = i % 4 < 2 ? 1 : 0.86;
    const x = gx + Math.cos(a) * gr * tooth;
    const y = gy + Math.sin(a) * gr * tooth;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(gx, gy, gr * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(w * 0.58, h * 0.25, w * 0.3, h * 0.2);
  ctx.strokeRect(w * 0.62, h * 0.55, w * 0.22, h * 0.25);
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(w * 0.55, h * 0.5);
  ctx.lineTo(w * 0.92, h * 0.5);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = `${Math.round(h * 0.045)}px monospace`;
  ctx.fillStyle = 'rgba(225,235,255,0.7)';
  ctx.fillText('SANCTUM / WORKSHOP / REV C', w * 0.56, h * 0.92);
  for (let i = 0; i < 12; i++) ctx.fillRect(w * (0.58 + r() * 0.3), h * (0.85 + r() * 0.02), w * 0.02, 1);
  return toTexture(c, true, false);
}

/** Calm code editor glow for the study monitors. */
export function screen(w: number, h: number, seed: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  const r = rng(seed);
  ctx.fillStyle = '#10151c';
  ctx.fillRect(0, 0, w, h);
  const lh = h / 30;
  const colors = ['#7aa2c8', '#c9a46a', '#9bb98a', '#d3cbbd', '#8f8aa8'];
  let indent = 0;
  for (let i = 1; i < 29; i++) {
    if (r() < 0.15) continue;
    indent = Math.max(0, Math.min(5, indent + (r() < 0.3 ? 1 : r() < 0.3 ? -1 : 0)));
    let x = w * 0.05 + indent * w * 0.03;
    const words = 1 + Math.floor(r() * 5);
    for (let k = 0; k < words; k++) {
      const len = w * (0.03 + r() * 0.1);
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, i * lh + lh * 0.3, len, lh * 0.4);
      x += len + w * 0.015;
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(0, 0, w * 0.04, h);
  return toTexture(c, true, false);
}

/** Soft radial blob used for fake contact shadows under furniture. */
export function blobShadow(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return toTexture(c, false, false);
}

/** Puffy cloud sprite. */
export function cloud(size: number, seed: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size / 2);
  const r = rng(seed);
  const h = size / 2;
  for (let i = 0; i < 26; i++) {
    const x = size * (0.18 + r() * 0.64);
    const y = h * (0.45 + r() * 0.25) - (1 - Math.abs(x / size - 0.5) * 2) * h * 0.15;
    const rad = h * (0.12 + r() * 0.22) * (1 - Math.abs(x / size - 0.5));
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return toTexture(c, false, false);
}

/** Horizontal band of mist. */
export function mist(size: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(size);
  const r = rng(61);
  for (let i = 0; i < 60; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = size * (0.08 + r() * 0.18);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) ctx.fillRect(ox + x - rad, oy + y - rad, rad * 2, rad * 2);
  }
  return toTexture(c, false, true);
}

/** Paper page used before any sketch exists. */
export function blankPaper(w: number, h: number): THREE.CanvasTexture {
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = '#f3ede1';
  ctx.fillRect(0, 0, w, h);
  speckle(ctx, w, h, rng(4), w * h * 0.01, 0.04, 0.04);
  return toTexture(c, true, false);
}
