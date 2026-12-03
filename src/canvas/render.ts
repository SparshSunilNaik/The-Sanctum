import {
  connectorEnds,
  objectBounds,
  rectsOverlap,
  type Background,
  type CanvasObject,
  type ConnectorObj,
  type Layer,
  type Pt,
  type Rect,
  type ShapeObj,
  type StrokeObj,
  type TextObj,
  type View,
} from './model';

/**
 * Drawing the vector model onto a 2D canvas. Everything here takes a view
 * (world → screen: screen = world × zoom + offset) so the same code renders
 * the live studio, thumbnails, exports and journal pages.
 */

export interface ToolLook {
  /** Width at no pressure and at full pressure, as multiples of size. */
  min: number;
  max: number;
  /** Variable-width outline (pen, pencil) or one constant-width path. */
  outline: boolean;
  composite: GlobalCompositeOperation;
  cap: CanvasLineCap;
  grain: boolean;
}

export const TOOL_LOOK: Record<StrokeObj['tool'], ToolLook> = {
  pen: { min: 0.3, max: 1.25, outline: true, composite: 'source-over', cap: 'round', grain: false },
  pencil: { min: 0.45, max: 1.0, outline: true, composite: 'source-over', cap: 'round', grain: true },
  marker: { min: 1, max: 1, outline: false, composite: 'source-over', cap: 'round', grain: false },
  highlighter: { min: 1, max: 1, outline: false, composite: 'multiply', cap: 'butt', grain: false },
  erase: { min: 1, max: 1, outline: false, composite: 'destination-out', cap: 'round', grain: false },
};

/** Width (world units) of a stroke at a pressure; light pressure gets finer control. */
export function strokeWidth(s: Pick<StrokeObj, 'tool' | 'size'>, pressure: number): number {
  const look = TOOL_LOOK[s.tool];
  const p = Math.pow(Math.min(1, Math.max(0, pressure)), 1.3);
  return s.size * (look.min + (look.max - look.min) * p);
}

/**
 * The closed outline of a variable-width stroke: left edge out, right edge
 * back. Pressure is lightly smoothed so pens that report jittery values still
 * give a calm line. Returns [] for fewer than two points.
 */
export function strokeOutline(s: Pick<StrokeObj, 'tool' | 'size' | 'points'>): { x: number; y: number }[] {
  const pts = s.points;
  if (pts.length < 2) return [];
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];
  let p = pts[0].p;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    p = p + (pts[i].p - p) * 0.45;
    // Taper the very ends a little, as a nib does.
    const end = Math.min(i, pts.length - 1 - i);
    const taper = end < 3 ? 0.6 + end * 0.13 : 1;
    const half = (strokeWidth(s, p) * taper) / 2;
    left.push({ x: pts[i].x - dy * half, y: pts[i].y + dx * half });
    right.push({ x: pts[i].x + dy * half, y: pts[i].y - dx * half });
  }
  return [...left, ...right.reverse()];
}

/** A smooth closed path through polygon points (quadratic through midpoints). */
function smoothPolygon(ctx: CanvasRenderingContext2D, poly: { x: number; y: number }[]) {
  const n = poly.length;
  ctx.moveTo((poly[n - 1].x + poly[0].x) / 2, (poly[n - 1].y + poly[0].y) / 2);
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  ctx.closePath();
}

function smoothLine(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
}

// Pencil grain: a tiny tile of noise, tinted per colour and cached.
const grainCache = new Map<string, CanvasPattern | string>();
function grainFor(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | string {
  const hit = grainCache.get(color);
  if (hit) return hit;
  if (typeof document === 'undefined') return color;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 48;
  const t = tile.getContext('2d');
  if (!t) return color;
  t.fillStyle = color;
  t.fillRect(0, 0, 48, 48);
  const img = t.getImageData(0, 0, 48, 48);
  let seed = 7;
  for (let i = 3; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    img.data[i] = 150 + ((seed / 2147483647) * 105) | 0;
  }
  t.putImageData(img, 0, 0);
  const pattern = ctx.createPattern(tile, 'repeat') ?? color;
  if (grainCache.size > 40) grainCache.clear();
  grainCache.set(color, pattern);
  return pattern;
}

export function drawStroke(ctx: CanvasRenderingContext2D, s: StrokeObj) {
  const pts = s.points;
  if (!pts.length) return;
  const look = TOOL_LOOK[s.tool];
  ctx.save();
  ctx.globalCompositeOperation = look.composite;
  ctx.globalAlpha = s.tool === 'erase' ? 1 : s.tool === 'highlighter' ? Math.min(s.opacity, 0.45) : s.opacity;
  const paint = look.grain ? grainFor(ctx, s.color) : s.color;
  ctx.fillStyle = paint;
  ctx.strokeStyle = s.tool === 'erase' ? '#000' : s.color;
  if (pts.length === 1 || (look.outline && pts.length < 3)) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, strokeWidth(s, pts[0].p) / 2, 0, Math.PI * 2);
    ctx.fill();
    if (pts.length === 1) {
      ctx.restore();
      return;
    }
  }
  if (look.outline) {
    const poly = strokeOutline(s);
    if (poly.length) {
      ctx.beginPath();
      smoothPolygon(ctx, poly);
      ctx.fill();
      // Round caps.
      for (const end of [pts[0], pts[pts.length - 1]]) {
        ctx.beginPath();
        ctx.arc(end.x, end.y, strokeWidth(s, end.p) * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    ctx.lineWidth = strokeWidth(s, 0.5);
    ctx.lineCap = look.cap;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    smoothLine(ctx, pts);
    ctx.stroke();
  }
  ctx.restore();
}

function arrowHead(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.max(10, size * 4.5);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - len * Math.cos(a - 0.42), y2 - len * Math.sin(a - 0.42));
  ctx.lineTo(x2 - len * Math.cos(a + 0.42), y2 - len * Math.sin(a + 0.42));
  ctx.closePath();
  ctx.fill();
}

export function drawShape(ctx: CanvasRenderingContext2D, o: ShapeObj) {
  ctx.save();
  ctx.globalAlpha = o.opacity;
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.lineWidth = o.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const x = Math.min(o.x1, o.x2);
  const y = Math.min(o.y1, o.y2);
  const w = Math.abs(o.x2 - o.x1);
  const h = Math.abs(o.y2 - o.y1);
  ctx.beginPath();
  switch (o.shape) {
    case 'rect': {
      const r = Math.min(10, w / 4, h / 4);
      ctx.roundRect(x, y, w, h, r);
      break;
    }
    case 'ellipse':
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'line':
    case 'arrow': {
      // Stop the shaft short of the arrow tip so the point stays sharp.
      const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
      const back = o.shape === 'arrow' ? Math.max(10, o.size * 4.5) * 0.7 : 0;
      ctx.moveTo(o.x1, o.y1);
      ctx.lineTo(o.x2 - Math.cos(a) * back, o.y2 - Math.sin(a) * back);
      break;
    }
  }
  if (o.fill && (o.shape === 'rect' || o.shape === 'ellipse')) {
    ctx.save();
    ctx.globalAlpha = o.opacity * 0.85;
    ctx.fillStyle = o.fill;
    ctx.fill();
    ctx.restore();
  }
  ctx.stroke();
  if (o.shape === 'arrow') arrowHead(ctx, o.x1, o.y1, o.x2, o.y2, o.size);
  ctx.restore();
}

export const FONTS: Record<TextObj['font'], string> = {
  sans: '"Inter", "SF Pro Text", system-ui, sans-serif',
  serif: '"Iowan Old Style", "Palatino", Georgia, serif',
  hand: '"Bradley Hand", "Segoe Print", "Comic Neue", cursive',
};

/** Wrap text into lines that fit a width, measured with the real font. */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/(\s+)/);
    let line = '';
    for (const w of words) {
      const next = line + w;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line.trimEnd());
        line = w.trimStart();
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export function drawText(ctx: CanvasRenderingContext2D, o: TextObj) {
  if (!o.text) return;
  ctx.save();
  ctx.fillStyle = o.color;
  ctx.font = `${o.fontSize}px ${FONTS[o.font]}`;
  ctx.textBaseline = 'top';
  const lh = o.fontSize * 1.35;
  wrapText(ctx, o.text, o.w).forEach((line, i) => ctx.fillText(line, o.x + 4, o.y + 4 + i * lh));
  ctx.restore();
}

export function drawConnector(ctx: CanvasRenderingContext2D, c: ConnectorObj, all: CanvasObject[]) {
  const ends = connectorEnds(c, all);
  if (!ends) return;
  const [a, b] = ends;
  ctx.save();
  ctx.strokeStyle = c.color;
  ctx.fillStyle = c.color;
  ctx.lineWidth = c.size;
  ctx.lineCap = 'round';
  // A gentle curve reads better than a ruler line between notes.
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const nx = -(b.y - a.y) * 0.12;
  const ny = (b.x - a.x) * 0.12;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(mx + nx, my + ny, b.x, b.y);
  ctx.stroke();
  arrowHead(ctx, mx + nx, my + ny, b.x, b.y, c.size);
  ctx.restore();
}

/** Images are drawn from a cache the caller fills (decoding is async). */
export type ImageSource = (assetId: string) => CanvasImageSource | null;

/** Recolour very dark ink so it stays readable on dark paper. */
export type InkAdapt = (color: string) => string;

export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 128;
  const n = parseInt(m[1], 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

export const lightenDarkInk: InkAdapt = (c) => (luminance(c) < 70 ? '#ece6da' : c);

export function inkAdaptFor(paper: string): InkAdapt | undefined {
  return isDark(paper) ? lightenDarkInk : undefined;
}

export function drawObject(ctx: CanvasRenderingContext2D, o: CanvasObject, all: CanvasObject[], images?: ImageSource, adapt?: InkAdapt) {
  if (adapt && o.type !== 'image' && !(o.type === 'stroke' && o.tool === 'erase')) o = { ...o, color: adapt(o.color) };
  switch (o.type) {
    case 'stroke':
      return drawStroke(ctx, o);
    case 'shape':
      return drawShape(ctx, o);
    case 'text':
      return drawText(ctx, o);
    case 'connector':
      return drawConnector(ctx, o, all);
    case 'image': {
      const img = images?.(o.asset);
      if (img) ctx.drawImage(img, o.x, o.y, o.w, o.h);
      else {
        ctx.save();
        ctx.fillStyle = 'rgba(120,110,95,0.18)';
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.restore();
      }
    }
  }
}

/** The world rectangle a screen of w×h px shows through a view. */
export function visibleWorld(view: View, w: number, h: number): Rect {
  return { x: -view.x / view.zoom, y: -view.y / view.zoom, w: w / view.zoom, h: h / view.zoom };
}

/**
 * Paper backgrounds drawn in screen space so lines stay crisp at any zoom.
 * Spacing doubles or halves to stay between comfortable limits.
 */
export function drawBackground(ctx: CanvasRenderingContext2D, bg: Background, paper: string, view: View, w: number, h: number, dpr = 1) {
  ctx.save();
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w * dpr, h * dpr);
  if (bg !== 'blank') {
    const dark = isDark(paper);
    ctx.fillStyle = ctx.strokeStyle = dark ? 'rgba(255,255,255,0.13)' : 'rgba(60,50,40,0.16)';
    let step = 32 * view.zoom;
    while (step < 14) step *= 2;
    while (step > 96) step /= 2;
    const ox = ((view.x % step) + step) % step;
    const oy = ((view.y % step) + step) % step;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 1;
    if (bg === 'dots') {
      const r = Math.max(0.8, Math.min(1.6, step / 28));
      for (let x = ox; x < w; x += step) for (let y = oy; y < h; y += step) ctx.fillRect(x - r / 2, y - r / 2, r, r);
    } else {
      ctx.beginPath();
      if (bg === 'grid') for (let x = ox; x < w; x += step) (ctx.moveTo(Math.round(x) + 0.5, 0), ctx.lineTo(Math.round(x) + 0.5, h));
      for (let y = oy; y < h; y += step) (ctx.moveTo(0, Math.round(y) + 0.5), ctx.lineTo(w, Math.round(y) + 0.5));
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function isDark(hex: string): boolean {
  return /^#?[0-9a-f]{6}$/i.test(hex) && luminance(hex) < 110;
}

/**
 * Render the objects of one layer onto a context that already holds the view
 * transform. Erase strokes cut through this layer only, so callers render
 * each layer onto its own surface. Objects outside `clip` are skipped.
 */
export function drawLayer(
  ctx: CanvasRenderingContext2D,
  objects: CanvasObject[],
  layer: string,
  clip: Rect | null,
  images?: ImageSource,
  adapt?: InkAdapt,
) {
  for (const o of objects) {
    if (o.layer !== layer) continue;
    if (clip) {
      const b = objectBounds(o, objects);
      if (b && !rectsOverlap(b, clip)) continue;
    }
    drawObject(ctx, o, objects, images, adapt);
  }
}

/**
 * Draw a whole document to a context (paper, then each visible layer). Uses
 * an offscreen surface per layer so erasers never cut through the paper or
 * other layers.
 */
export function renderDocument(
  ctx: CanvasRenderingContext2D,
  doc: { background: Background; paper: string; layers: Layer[]; objects: CanvasObject[] },
  view: View,
  w: number,
  h: number,
  dpr = 1,
  images?: ImageSource,
  opts: { background?: boolean } = {},
) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (opts.background !== false) drawBackground(ctx, doc.background, doc.paper, view, w, h, dpr);
  const clip = visibleWorld(view, w, h);
  const adapt = inkAdaptFor(doc.paper);
  const scratch = layerSurface(Math.ceil(w * dpr), Math.ceil(h * dpr));
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const hasErase = doc.objects.some((o) => o.layer === layer.id && o.type === 'stroke' && o.tool === 'erase');
    const target = hasErase && scratch ? scratch.getContext('2d')! : ctx;
    if (target !== ctx) {
      target.setTransform(1, 0, 0, 1, 0, 0);
      target.clearRect(0, 0, target.canvas.width, target.canvas.height);
    }
    target.setTransform(view.zoom * dpr, 0, 0, view.zoom * dpr, view.x * dpr, view.y * dpr);
    drawLayer(target, doc.objects, layer.id, clip, images, adapt);
    if (target !== ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(target.canvas, 0, 0);
    }
  }
  ctx.restore();
}

let scratchCanvas: HTMLCanvasElement | null = null;
function layerSurface(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!scratchCanvas) scratchCanvas = document.createElement('canvas');
  if (scratchCanvas.width !== w || scratchCanvas.height !== h) {
    scratchCanvas.width = w;
    scratchCanvas.height = h;
  }
  return scratchCanvas;
}

/** A view that fits a rectangle into w×h with a margin. */
export function fitView(r: Rect, w: number, h: number, margin = 24, maxZoom = 4): View {
  const zoom = Math.min(maxZoom, (w - margin * 2) / Math.max(1, r.w), (h - margin * 2) / Math.max(1, r.h));
  return { zoom, x: w / 2 - (r.x + r.w / 2) * zoom, y: h / 2 - (r.y + r.h / 2) * zoom };
}
