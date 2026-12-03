/**
 * The vector drawing model shared by the studio canvas, handwritten journal
 * pages and memory-wall notes. Pure data and geometry: no DOM, no React.
 *
 * Coordinates are "world units": one unit is one CSS pixel at 100% zoom.
 */

export type InkTool = 'pen' | 'pencil' | 'marker' | 'highlighter' | 'erase';
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow';
export type Background = 'blank' | 'grid' | 'dots' | 'lined';

export interface Pt {
  x: number;
  y: number;
  /** Pressure 0..1 (0.5 when the device does not report it). */
  p: number;
}

interface Base {
  id: string;
  layer: string;
}

export interface StrokeObj extends Base {
  type: 'stroke';
  tool: InkTool;
  color: string;
  size: number;
  opacity: number;
  points: Pt[];
}

export interface ShapeObj extends Base {
  type: 'shape';
  shape: ShapeKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  size: number;
  opacity: number;
  fill: string | null;
}

export interface TextObj extends Base {
  type: 'text';
  x: number;
  y: number;
  w: number;
  text: string;
  color: string;
  fontSize: number;
  font: 'sans' | 'serif' | 'hand';
}

export interface ImageObj extends Base {
  type: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Asset id in the assets store. */
  asset: string;
}

export interface ConnectorObj extends Base {
  type: 'connector';
  from: string;
  to: string;
  color: string;
  size: number;
}

export type CanvasObject = StrokeObj | ShapeObj | TextObj | ImageObj | ConnectorObj;

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
}

export interface View {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasDoc {
  id: string;
  v: 1;
  name: string;
  createdAt: number;
  updatedAt: number;
  background: Background;
  paper: string;
  layers: Layer[];
  objects: CanvasObject[];
  view: View;
  /** Small JPEG data URL for lists and the 3D desk. */
  thumbnail?: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const PAPERS = [
  { name: 'Cream', value: '#f4eee2' },
  { name: 'White', value: '#fbfaf7' },
  { name: 'Slate', value: '#2b2e33' },
  { name: 'Kraft', value: '#d9c7a7' },
];

export const INK_COLORS = [
  '#1f1d1b',
  '#3a3733',
  '#7a4b2a',
  '#2d4a8a',
  '#2f7d8c',
  '#5d7656',
  '#b6452c',
  '#c9892f',
  '#8a4f8a',
  '#f4eee2',
];

export const HIGHLIGHT_COLORS = ['#f6d94a', '#9be08a', '#8ad0f0', '#f3a0c0'];

let counter = 0;
export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  counter++;
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function newLayer(name = 'Layer 1'): Layer {
  return { id: uid(), name, visible: true, locked: false };
}

export function newCanvas(name = 'Untitled canvas', now = Date.now()): CanvasDoc {
  return {
    id: uid(),
    v: 1,
    name,
    createdAt: now,
    updatedAt: now,
    background: 'dots',
    paper: PAPERS[0].value,
    layers: [newLayer()],
    objects: [],
    view: { x: 0, y: 0, zoom: 1 },
  };
}

// Geometry -------------------------------------------------------------------

export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}

export function inflate(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 };
}

/** Rough text block height: lines × line height. */
export function textHeight(t: Pick<TextObj, 'text' | 'fontSize' | 'w'>): number {
  const charsPerLine = Math.max(4, Math.floor(t.w / (t.fontSize * 0.52)));
  let lines = 0;
  for (const para of t.text.split('\n')) lines += Math.max(1, Math.ceil(para.length / charsPerLine));
  return lines * t.fontSize * 1.35 + 8;
}

export function objectBounds(o: CanvasObject, all?: CanvasObject[]): Rect | null {
  switch (o.type) {
    case 'stroke': {
      if (!o.points.length) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of o.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return inflate({ x: minX, y: minY, w: maxX - minX, h: maxY - minY }, o.size);
    }
    case 'shape': {
      const x = Math.min(o.x1, o.x2);
      const y = Math.min(o.y1, o.y2);
      return inflate({ x, y, w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) }, o.size + (o.shape === 'arrow' ? o.size * 4 : 0));
    }
    case 'text':
      return { x: o.x, y: o.y, w: o.w, h: textHeight(o) };
    case 'image':
      return { x: o.x, y: o.y, w: o.w, h: o.h };
    case 'connector': {
      if (!all) return null;
      const ends = connectorEnds(o, all);
      if (!ends) return null;
      const [a, b] = ends;
      return inflate({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }, 12);
    }
  }
}

export function contentBounds(objects: CanvasObject[]): Rect | null {
  let r: Rect | null = null;
  for (const o of objects) r = unionRect(r, objectBounds(o, objects));
  return r;
}

export function centre(r: Rect) {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Where a ray from a rectangle's centre towards `to` leaves the rectangle. */
export function edgePoint(r: Rect, to: { x: number; y: number }) {
  const c = centre(r);
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  if (!dx && !dy) return c;
  const sx = dx ? r.w / 2 / Math.abs(dx) : Infinity;
  const sy = dy ? r.h / 2 / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: c.x + dx * s, y: c.y + dy * s };
}

/** End points of a connector, attached to the edges of the objects it joins. */
export function connectorEnds(c: ConnectorObj, all: CanvasObject[]) {
  const a = all.find((o) => o.id === c.from);
  const b = all.find((o) => o.id === c.to);
  if (!a || !b || a.type === 'connector' || b.type === 'connector') return null;
  const ra = objectBounds(a);
  const rb = objectBounds(b);
  if (!ra || !rb) return null;
  return [edgePoint(ra, centre(rb)), edgePoint(rb, centre(ra))] as const;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Does a point (within a tolerance) touch the object? */
export function hitTest(o: CanvasObject, x: number, y: number, tol: number, all: CanvasObject[] = []): boolean {
  switch (o.type) {
    case 'stroke': {
      const pts = o.points;
      const reach = tol + o.size / 2;
      if (pts.length === 1) return Math.hypot(x - pts[0].x, y - pts[0].y) <= reach;
      for (let i = 1; i < pts.length; i++) {
        if (distToSegment(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= reach) return true;
      }
      return false;
    }
    case 'shape': {
      if (o.shape === 'line' || o.shape === 'arrow') return distToSegment(x, y, o.x1, o.y1, o.x2, o.y2) <= tol + o.size;
      const r = objectBounds(o)!;
      const inside = x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
      if (o.fill) return inside;
      if (!inside) return false;
      const edge = Math.min(x - r.x, r.x + r.w - x, y - r.y, r.y + r.h - y);
      return edge <= tol + o.size * 2;
    }
    case 'text':
    case 'image': {
      const r = objectBounds(o)!;
      return x >= r.x - tol && x <= r.x + r.w + tol && y >= r.y - tol && y <= r.y + r.h + tol;
    }
    case 'connector': {
      const ends = connectorEnds(o, all);
      if (!ends) return false;
      return distToSegment(x, y, ends[0].x, ends[0].y, ends[1].x, ends[1].y) <= tol + o.size;
    }
  }
}

/** Topmost object under a point, on visible, unlocked layers. */
export function pick(doc: Pick<CanvasDoc, 'objects' | 'layers'>, x: number, y: number, tol: number): CanvasObject | null {
  const usable = new Set(doc.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
  for (let i = doc.objects.length - 1; i >= 0; i--) {
    const o = doc.objects[i];
    if (!usable.has(o.layer)) continue;
    if (o.type === 'stroke' && o.tool === 'erase') continue;
    if (hitTest(o, x, y, tol, doc.objects)) return o;
  }
  return null;
}

/** Objects whose bounds fall inside a selection rectangle. */
export function objectsInRect(doc: Pick<CanvasDoc, 'objects' | 'layers'>, r: Rect): string[] {
  const usable = new Set(doc.layers.filter((l) => l.visible && !l.locked).map((l) => l.id));
  return doc.objects
    .filter((o) => usable.has(o.layer) && o.type !== 'connector' && !(o.type === 'stroke' && o.tool === 'erase'))
    .filter((o) => {
      const b = objectBounds(o, doc.objects);
      return b && b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h;
    })
    .map((o) => o.id);
}

// Transforms -----------------------------------------------------------------

export function translate(o: CanvasObject, dx: number, dy: number): CanvasObject {
  switch (o.type) {
    case 'stroke':
      return { ...o, points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy, p: p.p })) };
    case 'shape':
      return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
    case 'text':
    case 'image':
      return { ...o, x: o.x + dx, y: o.y + dy };
    case 'connector':
      return o;
  }
}

/** Scale an object about an anchor point. */
export function scaleAbout(o: CanvasObject, ax: number, ay: number, sx: number, sy: number): CanvasObject {
  const X = (x: number) => ax + (x - ax) * sx;
  const Y = (y: number) => ay + (y - ay) * sy;
  const s = Math.sqrt(Math.abs(sx * sy));
  switch (o.type) {
    case 'stroke':
      return { ...o, size: Math.max(0.5, o.size * s), points: o.points.map((p) => ({ x: X(p.x), y: Y(p.y), p: p.p })) };
    case 'shape':
      return { ...o, x1: X(o.x1), y1: Y(o.y1), x2: X(o.x2), y2: Y(o.y2) };
    case 'text':
      return { ...o, x: X(o.x), y: Y(o.y), w: Math.max(40, o.w * Math.abs(sx)), fontSize: Math.max(6, o.fontSize * s) };
    case 'image':
      return { ...o, x: Math.min(X(o.x), X(o.x + o.w)), y: Math.min(Y(o.y), Y(o.y + o.h)), w: Math.max(8, Math.abs(o.w * sx)), h: Math.max(8, Math.abs(o.h * sy)) };
    case 'connector':
      return o;
  }
}

/**
 * Drop points that add nothing: closer than `minDist` to the previous kept
 * point. Keeps the first and last point.
 */
export function simplifyPoints(points: Pt[], minDist = 0.75): Pt[] {
  if (points.length <= 2) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const last = out[out.length - 1];
    if (Math.hypot(points[i].x - last.x, points[i].y - last.y) >= minDist) out.push(points[i]);
  }
  out.push(points[points.length - 1]);
  return out;
}

/** Remove objects and any connectors that hang off them. */
export function removeObjects(objects: CanvasObject[], ids: Set<string>): CanvasObject[] {
  return objects.filter(
    (o) => !ids.has(o.id) && !(o.type === 'connector' && (ids.has(o.from) || ids.has(o.to))),
  );
}

/** Copy objects with fresh ids, re-pointing connectors inside the copy. */
export function cloneObjects(objects: CanvasObject[], dx = 0, dy = 0): CanvasObject[] {
  const map = new Map<string, string>();
  for (const o of objects) map.set(o.id, uid());
  return objects
    .filter((o) => o.type !== 'connector' || (map.has(o.from) && map.has(o.to)))
    .map((o) => {
      const moved = translate(o, dx, dy);
      if (moved.type === 'connector') return { ...moved, id: map.get(o.id)!, from: map.get(moved.from)!, to: map.get(moved.to)! };
      return { ...moved, id: map.get(o.id)! };
    });
}

/** Asset ids referenced by a list of objects. */
export function assetIds(objects: CanvasObject[]): string[] {
  return objects.filter((o): o is ImageObj => o.type === 'image').map((o) => o.asset);
}
