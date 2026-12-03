import { History, type Snapshot } from './history';
import {
  cloneObjects,
  contentBounds,
  objectBounds,
  objectsInRect,
  pick,
  removeObjects,
  scaleAbout,
  simplifyPoints,
  translate,
  uid,
  unionRect,
  type Background,
  type CanvasObject,
  type ConnectorObj,
  type InkTool,
  type Layer,
  type Pt,
  type Rect,
  type ShapeKind,
  type ShapeObj,
  type StrokeObj,
  type TextObj,
  type View,
} from './model';
import { drawObject, drawStroke, fitView, renderDocument, isDark, inkAdaptFor } from './render';
import { cachedImage } from './assets';

/**
 * The drawing surface shared by the studio, journal pages and memory notes.
 * Plain DOM and canvas, no React: React owns the toolbars around it and talks
 * to it through settings, commands and two callbacks.
 *
 * Input model (iPad first):
 *  - Apple Pencil always draws with the current tool.
 *  - Fingers draw too until a Pencil is seen ("auto"), or always / never.
 *    When fingers do not draw, one finger pans.
 *  - Two fingers pan and pinch; a quick two-finger tap undoes, three redoes.
 *  - Palm heuristics: very large touch contacts are ignored, and touches are
 *    ignored entirely while the Pencil is on the glass. These are heuristics:
 *    the browser does not get the iPad's native palm rejection.
 */

export type ToolId = InkTool | 'erase-object' | 'select' | 'hand' | 'shape' | 'connector' | 'text';
export type FingerMode = 'auto' | 'draw' | 'pan';

export interface EngineSettings {
  tool: ToolId;
  color: string;
  size: number;
  opacity: number;
  shape: ShapeKind;
  fill: string | null;
  font: TextObj['font'];
  fontSize: number;
  layer: string;
  fingers: FingerMode;
}

export interface EngineDoc {
  background: Background;
  paper: string;
  layers: Layer[];
  objects: CanvasObject[];
}

export interface EngineUiState {
  selection: string[];
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  penSeen: boolean;
}

export interface EngineCallbacks {
  /** The document changed (an edit was committed). */
  onChange?: (doc: EngineDoc) => void;
  onView?: (view: View) => void;
  onUi?: (state: EngineUiState) => void;
  /** Ask the UI for a text editor over an object (screen rect in host px). */
  onEditText?: (obj: TextObj, rect: Rect) => void;
  onPenDetected?: () => void;
}

/** Bounded page (journal) instead of an endless canvas. */
export interface PageSpec {
  w: number;
  h: number;
  surround: string;
  /** Draw ink only: the page's paper and lines come from the page beneath. */
  transparent?: boolean;
  /** Keep the page fitted: no zooming or panning (journal pages). */
  lockZoom?: boolean;
}

const PALM_SIZE = 44; // CSS px; fingertips report ~10-30
const TAP_MS = 280;
const HANDLE = 14;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const INK: ToolId[] = ['pen', 'pencil', 'marker', 'highlighter', 'erase'];

type Mode =
  | { kind: 'idle' }
  | { kind: 'ink'; pointer: number; stroke: StrokeObj; finger: boolean; startedAt: number }
  | { kind: 'erase-object'; pointer: number; removed: Set<string> }
  | { kind: 'shape'; pointer: number; obj: ShapeObj }
  | { kind: 'connector'; pointer: number; from: CanvasObject; to: { x: number; y: number } }
  | { kind: 'marquee'; pointer: number; a: { x: number; y: number }; b: { x: number; y: number } }
  | { kind: 'move'; pointer: number; start: { x: number; y: number }; dx: number; dy: number; moved: boolean; hit: CanvasObject | null; wasSelected: boolean }
  | { kind: 'resize'; pointer: number; anchor: { x: number; y: number }; box: Rect; sx: number; sy: number }
  | { kind: 'pan'; pointer: number; last: { x: number; y: number } }
  | { kind: 'gesture' };

export class CanvasEngine {
  readonly host: HTMLElement;
  private base: HTMLCanvasElement;
  private live: HTMLCanvasElement;
  private doc: EngineDoc;
  private view: View;
  private rendered: View;
  private settings: EngineSettings;
  private cb: EngineCallbacks;
  private page: PageSpec | null;
  private history = new History();
  private selection: string[] = [];
  private hidden = new Set<string>();
  private mode: Mode = { kind: 'idle' };
  private touches = new Map<number, { x: number; y: number }>();
  private palms = new Set<number>();
  private gesture: { startDist: number; startMid: { x: number; y: number }; startView: View; at: number; maxTouches: number; travel: number } | null = null;
  private penDown = false;
  private penSeen = false;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private frame = 0;
  private dirtyBase = true;
  private lastBaseRender = 0;
  private lastTap = { at: 0, id: '' };
  private ro: ResizeObserver;
  private disposed = false;

  constructor(host: HTMLElement, doc: EngineDoc, view: View, settings: EngineSettings, cb: EngineCallbacks = {}, page: PageSpec | null = null) {
    this.host = host;
    this.doc = doc;
    this.view = { ...view };
    this.rendered = { ...view };
    this.settings = settings;
    this.cb = cb;
    this.page = page;
    host.classList.add('ink-host');
    this.base = document.createElement('canvas');
    this.live = document.createElement('canvas');
    for (const c of [this.base, this.live]) {
      c.className = 'ink-layer';
      host.appendChild(c);
    }
    this.base.dataset.testid = 'ink-canvas';
    this.live.style.pointerEvents = 'none';
    host.addEventListener('pointerdown', this.onDown);
    host.addEventListener('pointermove', this.onMove);
    host.addEventListener('pointerup', this.onUp);
    host.addEventListener('pointercancel', this.onCancel);
    host.addEventListener('wheel', this.onWheel, { passive: false });
    host.addEventListener('contextmenu', prevent);
    // Safari's own pinch gestures would zoom the page instead.
    host.addEventListener('gesturestart', prevent as EventListener);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.ro.disconnect();
    this.host.removeEventListener('pointerdown', this.onDown);
    this.host.removeEventListener('pointermove', this.onMove);
    this.host.removeEventListener('pointerup', this.onUp);
    this.host.removeEventListener('pointercancel', this.onCancel);
    this.host.removeEventListener('wheel', this.onWheel);
    this.host.removeEventListener('contextmenu', prevent);
    this.host.removeEventListener('gesturestart', prevent as EventListener);
    this.base.remove();
    this.live.remove();
    // Free the GPU-backed bitmaps now rather than at the next collection.
    this.base.width = this.base.height = this.live.width = this.live.height = 0;
  }

  // Public API ------------------------------------------------------------------

  getDoc(): EngineDoc {
    return this.doc;
  }

  getView(): View {
    return { ...this.view };
  }

  ui(): EngineUiState {
    return {
      selection: this.selection,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      zoom: this.view.zoom,
      penSeen: this.penSeen,
    };
  }

  /** Replace the document (e.g. a different canvas), clearing history. */
  load(doc: EngineDoc, view?: View) {
    this.cancelMode();
    this.doc = doc;
    this.history.clear();
    this.selection = [];
    this.hidden.clear();
    if (view) this.setView(view);
    this.invalidate(true);
    this.emitUi();
  }

  /** Appearance changes that are not edits (paper, background). */
  setLook(patch: Partial<Pick<EngineDoc, 'background' | 'paper'>>) {
    if ((patch.background ?? this.doc.background) === this.doc.background && (patch.paper ?? this.doc.paper) === this.doc.paper) return;
    this.doc = { ...this.doc, ...patch };
    this.host.style.background = this.hostBackground();
    this.invalidate(true);
    this.cb.onChange?.(this.doc);
  }

  setSettings(patch: Partial<EngineSettings>) {
    const toolChanged = patch.tool && patch.tool !== this.settings.tool;
    this.settings = { ...this.settings, ...patch };
    if (toolChanged && this.settings.tool !== 'select') this.select([]);
    this.host.dataset.tool = this.settings.tool;
  }

  /** Commit an edit with undo. */
  update(objects: CanvasObject[], layers: Layer[] = this.doc.layers) {
    this.history.push(this.snapshot());
    this.doc = { ...this.doc, objects, layers };
    const alive = new Set(objects.map((o) => o.id));
    this.selection = this.selection.filter((id) => alive.has(id));
    this.invalidate(true);
    this.cb.onChange?.(this.doc);
    this.emitUi();
  }

  undo() {
    const s = this.history.undo(this.snapshot());
    if (s) this.restore(s);
  }

  redo() {
    const s = this.history.redo(this.snapshot());
    if (s) this.restore(s);
  }

  select(ids: string[]) {
    this.selection = ids;
    this.drawOverlay();
    this.emitUi();
  }

  selected(): CanvasObject[] {
    const ids = new Set(this.selection);
    return this.doc.objects.filter((o) => ids.has(o.id));
  }

  deleteSelection() {
    if (!this.selection.length) return;
    this.update(removeObjects(this.doc.objects, new Set(this.selection)));
    this.select([]);
  }

  duplicateSelection() {
    const sel = this.selected();
    if (!sel.length) return;
    const copies = cloneObjects(sel, 24 / this.view.zoom, 24 / this.view.zoom);
    this.update([...this.doc.objects, ...copies]);
    this.select(copies.map((c) => c.id));
  }

  /** Bring selection to the front (or send to back). */
  arrange(front: boolean) {
    const ids = new Set(this.selection);
    if (!ids.size) return;
    const sel = this.doc.objects.filter((o) => ids.has(o.id));
    const rest = this.doc.objects.filter((o) => !ids.has(o.id));
    this.update(front ? [...rest, ...sel] : [...sel, ...rest]);
  }

  /** Restyle the selection (colour, size, opacity, fill, font). */
  restyle(patch: { color?: string; size?: number; opacity?: number; fill?: string | null; fontSize?: number; font?: TextObj['font'] }) {
    const ids = new Set(this.selection);
    if (!ids.size) return;
    this.update(
      this.doc.objects.map((o) => {
        if (!ids.has(o.id)) return o;
        switch (o.type) {
          case 'stroke':
            return o.tool === 'erase' ? o : { ...o, ...pickDefined({ color: patch.color, size: patch.size, opacity: patch.opacity }) };
          case 'shape':
            return { ...o, ...pickDefined({ color: patch.color, size: patch.size, opacity: patch.opacity, fill: patch.fill }) };
          case 'text':
            return { ...o, ...pickDefined({ color: patch.color, fontSize: patch.fontSize, font: patch.font }) };
          case 'connector':
            return { ...o, ...pickDefined({ color: patch.color, size: patch.size }) };
          default:
            return o;
        }
      }),
    );
  }

  moveSelectionToLayer(layer: string) {
    const ids = new Set(this.selection);
    this.update(this.doc.objects.map((o) => (ids.has(o.id) ? { ...o, layer } : o)));
  }

  /** Place an image in the middle of the view at a comfortable size. */
  addImage(asset: string, width: number, height: number) {
    const world = this.visibleWorld();
    const scale = Math.min(1, (world.w * 0.6) / width, (world.h * 0.6) / height);
    const w = width * scale;
    const h = height * scale;
    const obj: CanvasObject = { id: uid(), layer: this.settings.layer, type: 'image', asset, x: world.x + (world.w - w) / 2, y: world.y + (world.h - h) / 2, w, h };
    this.update([...this.doc.objects, obj]);
    this.setSettings({ tool: 'select' });
    this.select([obj.id]);
  }

  /** Finish editing a text object: empty text removes it. */
  commitText(id: string, text: string) {
    this.hidden.delete(id);
    const existing = this.doc.objects.find((o) => o.id === id);
    if (!existing || existing.type !== 'text') return this.invalidate(true);
    if (existing.text === text) return this.invalidate(true);
    if (!text.trim()) this.update(removeObjects(this.doc.objects, new Set([id])));
    else this.update(this.doc.objects.map((o) => (o.id === id ? { ...existing, text } : o)));
  }

  /** Remove a not-yet-committed text object (a new one left empty). */
  discardText(id: string) {
    this.hidden.delete(id);
    const o = this.doc.objects.find((x) => x.id === id);
    if (o && o.type === 'text' && !o.text) {
      // Was added without history; take it out without an undo step.
      this.doc = { ...this.doc, objects: this.doc.objects.filter((x) => x.id !== id) };
    }
    this.invalidate(true);
  }

  setView(v: View) {
    this.view = this.clampView({ ...v, zoom: clamp(v.zoom, this.minZoom(), this.maxZoom()) });
    this.invalidate(true);
    this.cb.onView?.(this.view);
    this.emitUi();
  }

  zoomBy(factor: number, at?: { x: number; y: number }) {
    const p = at ?? { x: this.width / 2, y: this.height / 2 };
    const zoom = clamp(this.view.zoom * factor, this.minZoom(), this.maxZoom());
    const k = zoom / this.view.zoom;
    this.setView({ zoom, x: p.x - (p.x - this.view.x) * k, y: p.y - (p.y - this.view.y) * k });
  }

  /** Fit all content (or the page) on screen. */
  fit() {
    if (this.page) return this.setView(this.pageView());
    const b = contentBounds(this.doc.objects);
    if (!b) return this.setView({ x: this.width / 2, y: this.height / 2, zoom: 1 });
    this.setView(fitView(b, this.width, this.height, 48, 2));
  }

  /** The canvas element holding the committed drawing (for snapshots). */
  surface() {
    return this.base;
  }

  // Internals -------------------------------------------------------------------

  private snapshot(): Snapshot {
    return { objects: this.doc.objects, layers: this.doc.layers };
  }

  private restore(s: Snapshot) {
    this.doc = { ...this.doc, objects: s.objects, layers: s.layers };
    const alive = new Set(s.objects.map((o) => o.id));
    this.selection = this.selection.filter((id) => alive.has(id));
    this.invalidate(true);
    this.cb.onChange?.(this.doc);
    this.emitUi();
  }

  private emitUi() {
    this.cb.onUi?.(this.ui());
  }

  private resize() {
    const r = this.host.getBoundingClientRect();
    this.width = Math.max(1, r.width);
    this.height = Math.max(1, r.height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [this.base, this.live]) {
      c.width = Math.round(this.width * this.dpr);
      c.height = Math.round(this.height * this.dpr);
      c.style.width = `${this.width}px`;
      c.style.height = `${this.height}px`;
    }
    this.host.style.background = this.hostBackground();
    if (this.page) this.view = this.clampView({ ...this.view, zoom: clamp(this.view.zoom, this.minZoom(), this.maxZoom()) });
    this.invalidate(true);
  }

  private hostBackground() {
    if (this.page?.transparent) return 'transparent';
    return this.page ? this.page.surround : this.doc.paper;
  }

  private pageView(): View {
    const p = this.page!;
    return fitView({ x: 0, y: 0, w: p.w, h: p.h }, this.width, this.height, p.transparent ? 0 : 16, 8);
  }

  private minZoom() {
    return this.page ? this.pageView().zoom : MIN_ZOOM;
  }

  private maxZoom() {
    return this.page?.lockZoom ? this.pageView().zoom : MAX_ZOOM;
  }

  /** Keep a page from sliding off screen. */
  private clampView(v: View): View {
    if (!this.page) return v;
    const pw = this.page.w * v.zoom;
    const ph = this.page.h * v.zoom;
    const fx = (this.width - pw) / 2;
    const fy = (this.height - ph) / 2;
    return {
      zoom: v.zoom,
      x: pw <= this.width ? fx : clamp(v.x, this.width - pw - 16, 16),
      y: ph <= this.height ? fy : clamp(v.y, this.height - ph - 16, 16),
    };
  }

  private visibleWorld(): Rect {
    return { x: -this.view.x / this.view.zoom, y: -this.view.y / this.view.zoom, w: this.width / this.view.zoom, h: this.height / this.view.zoom };
  }

  private toWorld(sx: number, sy: number) {
    return { x: (sx - this.view.x) / this.view.zoom, y: (sy - this.view.y) / this.view.zoom };
  }

  private local(e: { clientX: number; clientY: number }) {
    const r = this.host.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private point(e: PointerEvent): Pt {
    const l = this.local(e);
    const w = this.toWorld(l.x, l.y);
    const p = e.pointerType === 'pen' ? clamp(e.pressure || 0.5, 0.05, 1) : 0.5;
    return { x: w.x, y: w.y, p };
  }

  /** Schedule a redraw; `base` re-renders the committed drawing too. */
  invalidate(base = false) {
    if (base) this.dirtyBase = true;
    if (this.frame || this.disposed) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.dirtyBase) this.renderBase();
      this.drawOverlay();
    });
  }

  private renderBase() {
    this.dirtyBase = false;
    this.lastBaseRender = performance.now();
    const ctx = this.base.getContext('2d');
    if (!ctx) return;
    const objects = this.hidden.size ? this.doc.objects.filter((o) => !this.hidden.has(o.id)) : this.doc.objects;
    const moving = this.mode.kind === 'move' || this.mode.kind === 'resize' ? new Set(this.selection) : null;
    const shown = moving ? objects.map((o) => (moving.has(o.id) ? this.transformed(o) : o)) : objects;
    const doc = { ...this.doc, objects: shown };
    if (this.page) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.base.width, this.base.height);
      const v = this.view;
      const x = v.x * this.dpr;
      const y = v.y * this.dpr;
      const w = this.page.w * v.zoom * this.dpr;
      const h = this.page.h * v.zoom * this.dpr;
      if (!this.page.transparent) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 18 * this.dpr;
        ctx.fillStyle = this.doc.paper;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      renderDocument(ctx, doc, v, this.width, this.height, this.dpr, (id) => cachedImage(id, () => this.invalidate(true)), {
        background: !this.page.transparent,
      });
      ctx.restore();
    } else {
      renderDocument(ctx, doc, this.view, this.width, this.height, this.dpr, (id) => cachedImage(id, () => this.invalidate(true)));
    }
    this.rendered = { ...this.view };
    this.base.style.transform = '';
  }

  /** While a gesture runs, move the last render with CSS (cheap), re-render now and then. */
  private previewView() {
    const r = this.rendered;
    const k = this.view.zoom / r.zoom;
    const tx = this.view.x - r.x * k;
    const ty = this.view.y - r.y * k;
    this.base.style.transformOrigin = '0 0';
    this.base.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
    if (performance.now() - this.lastBaseRender > 260) this.invalidate(true);
    else this.invalidate(false);
  }

  private transformed(o: CanvasObject): CanvasObject {
    const m = this.mode;
    if (m.kind === 'move') return translate(o, m.dx, m.dy);
    if (m.kind === 'resize') return scaleAbout(o, m.anchor.x, m.anchor.y, m.sx, m.sy);
    return o;
  }

  private selectionBounds(): Rect | null {
    let r: Rect | null = null;
    const ids = new Set(this.selection);
    for (const o of this.doc.objects) if (ids.has(o.id)) r = unionRect(r, objectBounds(this.transformed(o), this.doc.objects));
    return r;
  }

  private drawOverlay() {
    const ctx = this.live.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.live.width, this.live.height);
    const v = this.view;
    const d = this.dpr;
    ctx.setTransform(v.zoom * d, 0, 0, v.zoom * d, v.x * d, v.y * d);
    const m = this.mode;
    if (m.kind === 'ink') {
      if (m.stroke.tool === 'erase') {
        // Show where the eraser passes as paper colour; the real cut lands on lift.
        drawStroke(ctx, { ...m.stroke, tool: 'marker', color: this.doc.paper, opacity: 1 });
      } else drawObject(ctx, m.stroke, this.doc.objects, undefined, inkAdaptFor(this.doc.paper));
    } else if (m.kind === 'shape') {
      drawObject(ctx, m.obj, this.doc.objects, undefined, inkAdaptFor(this.doc.paper));
    } else if (m.kind === 'connector') {
      const b = objectBounds(m.from, this.doc.objects);
      if (b) {
        ctx.save();
        ctx.strokeStyle = this.settings.color;
        ctx.lineWidth = Math.max(1.5, this.settings.size * 0.6);
        ctx.setLineDash([8 / v.zoom, 6 / v.zoom]);
        ctx.beginPath();
        ctx.moveTo(b.x + b.w / 2, b.y + b.h / 2);
        ctx.lineTo(m.to.x, m.to.y);
        ctx.stroke();
        ctx.restore();
      }
    } else if (m.kind === 'marquee') {
      ctx.save();
      ctx.setTransform(d, 0, 0, d, 0, 0);
      const a = this.toScreen(m.a);
      const b = this.toScreen(m.b);
      ctx.fillStyle = 'rgba(222,170,110,0.12)';
      ctx.strokeStyle = 'rgba(222,170,110,0.9)';
      ctx.setLineDash([6, 4]);
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.strokeRect(Math.min(a.x, b.x) + 0.5, Math.min(a.y, b.y) + 0.5, Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.restore();
    }
    if (this.selection.length && m.kind !== 'ink') {
      const r = this.selectionBounds();
      if (r) {
        ctx.save();
        ctx.setTransform(d, 0, 0, d, 0, 0);
        const a = this.toScreen({ x: r.x, y: r.y });
        const w = r.w * v.zoom;
        const h = r.h * v.zoom;
        const dark = isDark(this.doc.paper);
        ctx.strokeStyle = dark ? 'rgba(255,220,170,0.9)' : 'rgba(176,112,48,0.95)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(a.x - 4, a.y - 4, w + 8, h + 8);
        ctx.setLineDash([]);
        ctx.fillStyle = '#fff';
        for (const [hx, hy] of this.handles(r)) {
          ctx.beginPath();
          ctx.arc(hx, hy, HANDLE / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  private toScreen(p: { x: number; y: number }) {
    return { x: p.x * this.view.zoom + this.view.x, y: p.y * this.view.zoom + this.view.y };
  }

  /** Screen positions of the four corner handles. */
  private handles(r: Rect): [number, number][] {
    const a = this.toScreen({ x: r.x, y: r.y });
    const w = r.w * this.view.zoom;
    const h = r.h * this.view.zoom;
    return [
      [a.x - 4, a.y - 4],
      [a.x + w + 4, a.y - 4],
      [a.x + w + 4, a.y + h + 4],
      [a.x - 4, a.y + h + 4],
    ];
  }

  private cancelMode() {
    this.mode = { kind: 'idle' };
    this.base.style.transform = '';
  }

  private fingersDraw() {
    const f = this.settings.fingers;
    return f === 'draw' || (f === 'auto' && !this.penSeen);
  }

  private tolerance() {
    return 8 / this.view.zoom;
  }

  private usableLayer(): boolean {
    const l = this.doc.layers.find((x) => x.id === this.settings.layer);
    return !!l && l.visible && !l.locked;
  }

  // Pointer events -----------------------------------------------------------------

  private onDown = (e: PointerEvent) => {
    if (this.disposed) return;
    e.preventDefault();
    e.stopPropagation();
    const isTouch = e.pointerType === 'touch';
    const isPen = e.pointerType === 'pen';
    if (isPen) {
      this.penDown = true;
      if (!this.penSeen) {
        this.penSeen = true;
        this.cb.onPenDetected?.();
        this.emitUi();
      }
      // A finger stroke in progress was probably the resting hand.
      if (this.mode.kind === 'ink' && this.mode.finger) this.cancelMode();
      this.touches.clear();
      this.gesture = null;
    }
    if (isTouch) {
      if (this.penDown) return; // hand resting while writing
      if ((e.width > PALM_SIZE || e.height > PALM_SIZE) && INK.includes(this.settings.tool)) {
        this.palms.add(e.pointerId);
        return;
      }
      const l = this.local(e);
      this.touches.set(e.pointerId, l);
      if (this.touches.size >= 2) {
        // A second finger: whatever the first started becomes a gesture.
        this.mode = { kind: 'gesture' };
        this.beginGesture();
        this.drawOverlay();
        return;
      }
    }
    try {
      this.host.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic events cannot be captured */
    }
    const l = this.local(e);
    // Middle button, or a finger when fingers do not draw, or the hand tool: pan.
    if (e.button === 1 || this.settings.tool === 'hand' || (isTouch && !this.fingersDraw() && this.settings.tool !== 'select')) {
      this.mode = { kind: 'pan', pointer: e.pointerId, last: l };
      return;
    }
    this.startTool(e, isTouch);
  };

  private startTool(e: PointerEvent, finger: boolean) {
    const s = this.settings;
    const pt = this.point(e);
    const id = e.pointerId;
    if (INK.includes(s.tool)) {
      if (!this.usableLayer()) return;
      this.mode = {
        kind: 'ink',
        pointer: id,
        finger,
        startedAt: performance.now(),
        stroke: { id: uid(), layer: s.layer, type: 'stroke', tool: s.tool as InkTool, color: s.color, size: s.size, opacity: s.tool === 'highlighter' ? Math.min(s.opacity, 0.45) : s.opacity, points: [pt] },
      };
      this.invalidate();
      return;
    }
    switch (s.tool) {
      case 'erase-object':
        this.mode = { kind: 'erase-object', pointer: id, removed: new Set() };
        this.eraseAt(pt);
        return;
      case 'shape':
        if (!this.usableLayer()) return;
        this.mode = {
          kind: 'shape',
          pointer: id,
          obj: { id: uid(), layer: s.layer, type: 'shape', shape: s.shape, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color: s.color, size: Math.max(1, s.size * 0.6), opacity: s.opacity, fill: s.fill },
        };
        return;
      case 'connector': {
        const from = pick(this.doc, pt.x, pt.y, this.tolerance());
        if (!from || from.type === 'connector') return;
        this.mode = { kind: 'connector', pointer: id, from, to: pt };
        this.invalidate();
        return;
      }
      case 'text': {
        const hit = pick(this.doc, pt.x, pt.y, this.tolerance());
        if (hit?.type === 'text') return this.editText(hit);
        if (!this.usableLayer()) return;
        const obj: TextObj = { id: uid(), layer: s.layer, type: 'text', x: pt.x - 4, y: pt.y - s.fontSize * 0.7, w: Math.max(160, 320 / this.view.zoom), text: '', color: s.color, fontSize: s.fontSize, font: s.font };
        // Added quietly; becomes an undoable edit once it has text.
        this.doc = { ...this.doc, objects: [...this.doc.objects, obj] };
        this.editText(obj);
        return;
      }
      case 'select':
        return this.startSelect(e, pt);
    }
  }

  private startSelect(e: PointerEvent, pt: Pt) {
    const l = this.local(e);
    const r = this.selectionBounds();
    if (r) {
      const corners = this.handles(r);
      for (let i = 0; i < 4; i++) {
        if (Math.hypot(l.x - corners[i][0], l.y - corners[i][1]) <= HANDLE * 1.4) {
          const opp = corners[(i + 2) % 4];
          const anchor = this.toWorld(opp[0], opp[1]);
          this.mode = { kind: 'resize', pointer: e.pointerId, anchor, box: r, sx: 1, sy: 1 };
          return;
        }
      }
    }
    const hit = pick(this.doc, pt.x, pt.y, this.tolerance());
    const inside = r && pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    if (hit || inside) {
      const wasSelected = !!hit && this.selection.includes(hit.id);
      if (hit && !wasSelected && !inside) this.select([hit.id]);
      this.mode = { kind: 'move', pointer: e.pointerId, start: pt, dx: 0, dy: 0, moved: false, hit, wasSelected };
      return;
    }
    this.select([]);
    this.mode = { kind: 'marquee', pointer: e.pointerId, a: pt, b: pt };
  }

  private eraseAt(pt: Pt) {
    const m = this.mode;
    if (m.kind !== 'erase-object') return;
    const hit = pick({ objects: this.doc.objects.filter((o) => !m.removed.has(o.id)), layers: this.doc.layers }, pt.x, pt.y, this.tolerance() * 1.5);
    if (hit) {
      m.removed.add(hit.id);
      this.hidden.add(hit.id);
      this.invalidate(true);
    }
  }

  private editText(obj: TextObj) {
    this.hidden.add(obj.id);
    this.invalidate(true);
    const a = this.toScreen({ x: obj.x, y: obj.y });
    this.cb.onEditText?.(obj, { x: a.x, y: a.y, w: obj.w * this.view.zoom, h: Math.max(obj.fontSize * 1.6, 40) * this.view.zoom });
  }

  private onMove = (e: PointerEvent) => {
    if (this.disposed || this.palms.has(e.pointerId)) return;
    if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
      this.touches.set(e.pointerId, this.local(e));
      if (this.gesture) return this.moveGesture();
    }
    const m = this.mode;
    if (m.kind === 'idle' || m.kind === 'gesture' || m.pointer !== e.pointerId) return;
    switch (m.kind) {
      case 'ink': {
        const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
        for (const ev of events.length ? events : [e]) m.stroke.points.push(this.point(ev));
        this.invalidate();
        return;
      }
      case 'pan': {
        const l = this.local(e);
        this.view = this.clampView({ ...this.view, x: this.view.x + l.x - m.last.x, y: this.view.y + l.y - m.last.y });
        m.last = l;
        this.previewView();
        return;
      }
      case 'erase-object':
        return this.eraseAt(this.point(e));
      case 'shape': {
        const p = this.point(e);
        m.obj = { ...m.obj, x2: p.x, y2: p.y };
        this.invalidate();
        return;
      }
      case 'connector':
        m.to = this.point(e);
        this.invalidate();
        return;
      case 'marquee':
        m.b = this.point(e);
        this.invalidate();
        return;
      case 'move': {
        const p = this.point(e);
        m.dx = p.x - m.start.x;
        m.dy = p.y - m.start.y;
        if (Math.hypot(m.dx, m.dy) * this.view.zoom > 3) m.moved = true;
        if (m.moved) this.invalidate(true);
        return;
      }
      case 'resize': {
        const p = this.point(e);
        const bw = m.box.w || 1;
        const bh = m.box.h || 1;
        const sx = (p.x - m.anchor.x) / ((m.anchor.x <= m.box.x + 1e-6 ? m.box.x + bw : m.box.x) - m.anchor.x);
        const sy = (p.y - m.anchor.y) / ((m.anchor.y <= m.box.y + 1e-6 ? m.box.y + bh : m.box.y) - m.anchor.y);
        // Keep proportions: the gentler of the two scales wins, never flips.
        const s = clamp(Math.min(Math.abs(sx), Math.abs(sy)) || 0.05, 0.05, 40);
        m.sx = s;
        m.sy = s;
        this.invalidate(true);
        return;
      }
    }
  };

  private onUp = (e: PointerEvent) => {
    if (this.disposed) return;
    if (e.pointerType === 'pen') this.penDown = false;
    if (this.palms.delete(e.pointerId)) return;
    if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
      this.touches.delete(e.pointerId);
      if (this.gesture) {
        if (this.touches.size === 0) this.endGesture();
        return;
      }
    }
    const m = this.mode;
    if (m.kind === 'idle' || m.kind === 'gesture' || m.pointer !== e.pointerId) return;
    this.mode = { kind: 'idle' };
    switch (m.kind) {
      case 'ink': {
        const stroke = { ...m.stroke, points: simplifyPoints(m.stroke.points, 0.6 / this.view.zoom) };
        this.update([...this.doc.objects, stroke]);
        return;
      }
      case 'pan':
        this.invalidate(true);
        this.cb.onView?.(this.view);
        return;
      case 'erase-object':
        m.removed.forEach((id) => this.hidden.delete(id));
        if (m.removed.size) this.update(removeObjects(this.doc.objects, m.removed));
        return;
      case 'shape': {
        const o = m.obj;
        if (Math.hypot(o.x2 - o.x1, o.y2 - o.y1) * this.view.zoom < 6) return this.invalidate();
        this.update([...this.doc.objects, o]);
        return;
      }
      case 'connector': {
        const to = pick(this.doc, m.to.x, m.to.y, this.tolerance());
        this.invalidate();
        if (!to || to.type === 'connector' || to.id === m.from.id) return;
        const c: ConnectorObj = { id: uid(), layer: this.settings.layer, type: 'connector', from: m.from.id, to: to.id, color: this.settings.color, size: Math.max(1.5, this.settings.size * 0.5) };
        this.update([...this.doc.objects, c]);
        return;
      }
      case 'marquee': {
        const r = { x: Math.min(m.a.x, m.b.x), y: Math.min(m.a.y, m.b.y), w: Math.abs(m.b.x - m.a.x), h: Math.abs(m.b.y - m.a.y) };
        this.select(r.w * this.view.zoom > 4 ? objectsInRect(this.doc, r) : []);
        return;
      }
      case 'move': {
        if (m.moved) {
          const ids = new Set(this.selection);
          const objects = this.doc.objects.map((o) => (ids.has(o.id) ? translate(o, m.dx, m.dy) : o));
          this.update(objects);
          return;
        }
        // A tap: double-tap text to edit it; tap another object to select it.
        const now = performance.now();
        if (m.hit?.type === 'text' && this.lastTap.id === m.hit.id && now - this.lastTap.at < 450) {
          this.lastTap = { at: 0, id: '' };
          return this.editText(m.hit);
        }
        this.lastTap = { at: now, id: m.hit?.id ?? '' };
        if (m.hit && m.wasSelected && this.selection.length > 1) this.select([m.hit.id]);
        else if (m.hit && !m.wasSelected) this.select([m.hit.id]);
        this.invalidate(true);
        return;
      }
      case 'resize': {
        const ids = new Set(this.selection);
        const objects = this.doc.objects.map((o) => (ids.has(o.id) ? scaleAbout(o, m.anchor.x, m.anchor.y, m.sx, m.sy) : o));
        this.update(objects);
        return;
      }
    }
  };

  private onCancel = (e: PointerEvent) => {
    if (e.pointerType === 'pen') this.penDown = false;
    this.palms.delete(e.pointerId);
    this.touches.delete(e.pointerId);
    if (this.gesture && this.touches.size === 0) {
      this.gesture = null;
      this.invalidate(true);
    }
    const m = this.mode;
    if (m.kind !== 'idle' && m.kind !== 'gesture' && m.pointer === e.pointerId) {
      if (m.kind === 'erase-object') m.removed.forEach((id) => this.hidden.delete(id));
      this.cancelMode();
      this.invalidate(true);
    }
  };

  private beginGesture() {
    const pts = [...this.touches.values()];
    const [a, b] = pts;
    const mid = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;
    if (this.gesture) {
      // A third finger joined: restart from here, remember it for the tap.
      this.gesture = { ...this.gesture, startDist: b ? Math.hypot(b.x - a.x, b.y - a.y) : 1, startMid: mid, startView: { ...this.view }, maxTouches: Math.max(this.gesture.maxTouches, pts.length) };
      return;
    }
    this.gesture = { startDist: b ? Math.hypot(b.x - a.x, b.y - a.y) : 1, startMid: mid, startView: { ...this.view }, at: performance.now(), maxTouches: pts.length, travel: 0 };
  }

  private moveGesture() {
    const g = this.gesture;
    if (!g) return;
    const pts = [...this.touches.values()];
    if (pts.length > g.maxTouches) return this.beginGesture();
    if (pts.length < 2) return;
    const [a, b] = pts;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    g.travel = Math.max(g.travel, Math.hypot(mid.x - g.startMid.x, mid.y - g.startMid.y), Math.abs(dist - g.startDist));
    const zoom = clamp(g.startView.zoom * (dist / Math.max(1, g.startDist)), this.minZoom(), this.maxZoom());
    const k = zoom / g.startView.zoom;
    this.view = this.clampView({
      zoom,
      x: mid.x - (g.startMid.x - g.startView.x) * k,
      y: mid.y - (g.startMid.y - g.startView.y) * k,
    });
    this.previewView();
  }

  private endGesture() {
    const g = this.gesture;
    this.gesture = null;
    this.mode = { kind: 'idle' };
    this.invalidate(true);
    this.cb.onView?.(this.view);
    this.emitUi();
    if (!g) return;
    // A quick tap with two fingers undoes; with three, redoes.
    if (performance.now() - g.at < TAP_MS && g.travel < 12) {
      if (g.maxTouches === 2) this.undo();
      else if (g.maxTouches >= 3) this.redo();
    }
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const l = this.local(e);
    if (e.ctrlKey || e.metaKey) this.zoomBy(Math.exp(-e.deltaY * 0.01), l);
    else {
      this.view = this.clampView({ ...this.view, x: this.view.x - e.deltaX, y: this.view.y - e.deltaY });
      this.previewView();
      clearTimeout(this.wheelTimer);
      this.wheelTimer = window.setTimeout(() => {
        this.invalidate(true);
        this.cb.onView?.(this.view);
      }, 140);
    }
  };
  private wheelTimer = 0;
}

function prevent(e: Event) {
  e.preventDefault();
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

function pickDefined<T extends Record<string, unknown>>(o: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k in o) if (o[k] !== undefined) out[k] = o[k];
  return out;
}
