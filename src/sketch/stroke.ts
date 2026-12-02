/**
 * Vector sketch model. Strokes are stored as points with pressure so the
 * drawing can be re-rendered at any resolution, undone, and exported.
 */

export type ToolId = 'pencil' | 'ink' | 'wash' | 'eraser';

export interface StrokePoint {
  x: number; // 0..1 of page width
  y: number; // 0..1 of page height
  p: number; // pressure 0..1
}

export interface Stroke {
  tool: ToolId;
  color: string;
  /** Base width as a fraction of page width. */
  size: number;
  points: StrokePoint[];
}

export interface ToolSpec {
  label: string;
  /** Width multiplier at zero and full pressure. */
  minW: number;
  maxW: number;
  alpha: number;
  composite: GlobalCompositeOperation;
}

export const TOOLS: Record<ToolId, ToolSpec> = {
  pencil: { label: 'Pencil', minW: 0.35, maxW: 1.0, alpha: 0.82, composite: 'source-over' },
  ink: { label: 'Ink', minW: 0.25, maxW: 1.6, alpha: 1, composite: 'source-over' },
  wash: { label: 'Wash', minW: 2.5, maxW: 5, alpha: 0.16, composite: 'multiply' },
  eraser: { label: 'Eraser', minW: 3, maxW: 4, alpha: 1, composite: 'destination-out' },
};

export const PALETTE = [
  { name: 'Graphite', value: '#3a3733' },
  { name: 'Ink', value: '#14161c' },
  { name: 'Sepia', value: '#7a4b2a' },
  { name: 'Ultramarine', value: '#2d4a8a' },
  { name: 'Sage', value: '#5d7656' },
  { name: 'Vermilion', value: '#b6452c' },
];

/** Pressure from a pointer event. Mouse and some touch screens report 0 or 0.5 constantly. */
export function normalisePressure(pointerType: string, pressure: number): number {
  if (pointerType === 'pen') return Math.min(1, Math.max(0.05, pressure));
  return 0.5;
}

/** Stroke width in pixels at a given pressure. */
export function widthAt(stroke: Pick<Stroke, 'tool' | 'size'>, pressure: number, pageWidthPx: number): number {
  const spec = TOOLS[stroke.tool];
  // A slight curve gives finer control at light pressure, like graphite.
  const p = Math.pow(pressure, 1.4);
  return Math.max(0.5, stroke.size * pageWidthPx * (spec.minW + (spec.maxW - spec.minW) * p));
}

/** Drop points closer than `minDist` (page units) to the previous kept point. */
export function simplify(points: StrokePoint[], minDist = 0.0015): StrokePoint[] {
  if (points.length < 3) return points.slice();
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const last = out[out.length - 1];
    if (Math.hypot(points[i].x - last.x, points[i].y - last.y) >= minDist) out.push(points[i]);
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Draw a stroke onto a 2D context. Segments are drawn as quadratic curves
 * through midpoints with per-segment width for pressure variation.
 */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, w: number, h: number) {
  const spec = TOOLS[s.tool];
  const pts = s.points;
  if (!pts.length) return;
  ctx.save();
  ctx.globalCompositeOperation = spec.composite;
  ctx.globalAlpha = spec.alpha;
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (pts.length === 1) {
    const r = widthAt(s, pts[0].p, w) / 2;
    ctx.beginPath();
    ctx.arc(pts[0].x * w, pts[0].y * h, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (s.tool === 'wash') {
    // Washes are a single path so overlaps within a stroke do not darken.
    ctx.lineWidth = widthAt(s, avgPressure(pts), w);
    ctx.beginPath();
    ctx.moveTo(pts[0].x * w, pts[0].y * h);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = ((pts[i].x + pts[i + 1].x) / 2) * w;
      const my = ((pts[i].y + pts[i + 1].y) / 2) * h;
      ctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x * w, last.y * h);
    ctx.stroke();
    ctx.restore();
    return;
  }
  let px = pts[0].x * w;
  let py = pts[0].y * h;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = ((a.x + b.x) / 2) * w;
    const my = ((a.y + b.y) / 2) * h;
    ctx.lineWidth = widthAt(s, (a.p + b.p) / 2, w);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(a.x * w, a.y * h, mx, my);
    ctx.stroke();
    px = mx;
    py = my;
  }
  const last = pts[pts.length - 1];
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(last.x * w, last.y * h);
  ctx.stroke();
  ctx.restore();
}

function avgPressure(pts: StrokePoint[]) {
  return pts.reduce((s, p) => s + p.p, 0) / pts.length;
}

/** Paint the paper and every stroke. Erasers cut through ink to a separate ink layer. */
export function renderPage(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  w: number,
  h: number,
  paper = '#f3ede1',
  inkLayer?: CanvasRenderingContext2D,
) {
  const target = inkLayer ?? ctx;
  if (inkLayer) inkLayer.clearRect(0, 0, w, h);
  for (const s of strokes) drawStroke(target, s, w, h);
  if (inkLayer) {
    ctx.save();
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(inkLayer.canvas, 0, 0);
    ctx.restore();
  }
}
