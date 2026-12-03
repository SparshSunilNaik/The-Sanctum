/**
 * Pure conversions from older record shapes, plus normalisers that make any
 * stored or imported record safe to use. Used by the IndexedDB upgrade and by
 * backup restore, so old backups import into the current schema.
 */
import { newCanvas, newLayer, simplifyPoints, uid, type CanvasDoc, type CanvasObject, type InkTool, type StrokeObj } from '../canvas/model';
import {
  APPLICATION_STATUSES,
  type Application,
  type JournalEntry,
  type JournalEntryV1,
  type MemoryItem,
  type Project,
  type SketchPage,
  type WorkspaceItem,
} from './types';

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const bool = (v: unknown, d = false) => (typeof v === 'boolean' ? v : d);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);

/** Old sketchbook pages were 1.414:1 with coordinates 0..1 of the page. */
export const LEGACY_PAGE = { w: 1400, h: 990 };

const LEGACY_TOOL: Record<string, { tool: InkTool; opacity: number; width: number }> = {
  pencil: { tool: 'pencil', opacity: 0.82, width: 1 },
  ink: { tool: 'pen', opacity: 1, width: 1.2 },
  wash: { tool: 'marker', opacity: 0.16, width: 3.6 },
  eraser: { tool: 'erase', opacity: 1, width: 3.5 },
};

export function sketchToCanvas(page: SketchPage, index: number): CanvasDoc {
  const doc = newCanvas(`Sketchbook page ${index + 1}`, page.createdAt);
  doc.id = page.id;
  doc.updatedAt = page.updatedAt;
  doc.background = 'blank';
  const layer = doc.layers[0].id;
  doc.objects = (page.strokes ?? []).map((s): StrokeObj => {
    const spec = LEGACY_TOOL[s.tool] ?? LEGACY_TOOL.pencil;
    return {
      id: uid(),
      layer,
      type: 'stroke',
      tool: spec.tool,
      color: s.color,
      opacity: spec.opacity,
      size: Math.max(0.6, s.size * LEGACY_PAGE.w * spec.width),
      points: s.points.map((p) => ({ x: p.x * LEGACY_PAGE.w, y: p.y * LEGACY_PAGE.h, p: p.p })),
    };
  });
  doc.view = { x: -40, y: -40, zoom: 0.7 };
  if (page.thumbnail) doc.thumbnail = page.thumbnail;
  return doc;
}

export function journalV1ToV2(e: JournalEntryV1): JournalEntry {
  return {
    id: e.id,
    v: 2,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    title: e.title ?? '',
    pages: [{ id: uid(), text: e.body ?? '', objects: [] }],
    tags: [],
    bookmarked: false,
    paper: 'lined',
    tone: 'cream',
  };
}

function objects(v: unknown): CanvasObject[] {
  return arr<CanvasObject>(v).filter((o) => o && typeof o === 'object' && typeof o.id === 'string' && typeof o.type === 'string');
}

export function normaliseCanvas(raw: unknown): CanvasDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<CanvasDoc>;
  if (typeof r.id !== 'string') return null;
  const layers = arr<CanvasDoc['layers'][number]>(r.layers).filter((l) => l && typeof l.id === 'string');
  const doc: CanvasDoc = {
    id: r.id,
    v: 1,
    name: str(r.name, 'Untitled canvas'),
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
    background: oneOf(r.background, ['blank', 'grid', 'dots', 'lined'] as const, 'dots'),
    paper: str(r.paper, '#f4eee2'),
    layers: layers.length ? layers : [newLayer()],
    objects: objects(r.objects),
    view: r.view && typeof r.view === 'object' ? { x: num(r.view.x), y: num(r.view.y), zoom: Math.min(8, Math.max(0.1, num(r.view.zoom, 1))) } : { x: 0, y: 0, zoom: 1 },
    thumbnail: typeof r.thumbnail === 'string' ? r.thumbnail : undefined,
  };
  // Objects on a missing layer move to the first layer.
  const ids = new Set(doc.layers.map((l) => l.id));
  doc.objects = doc.objects.map((o) => (ids.has(o.layer) ? o : { ...o, layer: doc.layers[0].id }));
  return doc;
}

export function normaliseJournal(raw: unknown): JournalEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  if (r.v !== 2 && typeof r.body === 'string') return journalV1ToV2(r as unknown as JournalEntryV1);
  const pages = arr<Record<string, unknown>>(r.pages)
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({ id: str(p.id, uid()), text: str(p.text), objects: objects(p.objects) }));
  return {
    id: r.id,
    v: 2,
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
    title: str(r.title),
    pages: pages.length ? pages : [{ id: uid(), text: '', objects: [] }],
    tags: arr<unknown>(r.tags).filter((t): t is string => typeof t === 'string'),
    bookmarked: bool(r.bookmarked),
    paper: oneOf(r.paper, ['plain', 'lined', 'dotted', 'grid'] as const, 'lined'),
    tone: oneOf(r.tone, ['cream', 'white', 'night'] as const, 'cream'),
  };
}

export function normaliseMemory(raw: unknown): MemoryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  return {
    id: r.id,
    kind: oneOf(r.kind, ['photo', 'polaroid', 'note', 'quote', 'letter', 'milestone'] as const, 'note'),
    x: num(r.x),
    y: num(r.y),
    w: Math.min(2.4, Math.max(0.12, num(r.w, 0.4))),
    rotation: num(r.rotation),
    frame: oneOf(r.frame, ['oak', 'walnut', 'black', 'brass', 'white', 'none'] as const, 'oak'),
    z: num(r.z),
    title: str(r.title),
    text: str(r.text),
    date: str(r.date),
    description: str(r.description),
    asset: typeof r.asset === 'string' ? r.asset : undefined,
    original: typeof r.original === 'string' ? r.original : undefined,
    ink: r.ink ? objects(r.ink) : undefined,
    tint: typeof r.tint === 'string' ? r.tint : undefined,
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
  };
}

export function normaliseProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  return {
    id: r.id,
    name: str(r.name, 'Untitled project'),
    description: str(r.description),
    status: oneOf(r.status, ['idea', 'active', 'paused', 'done'] as const, 'idea'),
    notes: str(r.notes),
    repo: str(r.repo),
    deploy: str(r.deploy),
    tasks: arr<Record<string, unknown>>(r.tasks)
      .filter((t) => t && typeof t.id === 'string')
      .map((t) => ({
        id: t.id as string,
        title: str(t.title),
        status: oneOf(t.status, ['todo', 'doing', 'done'] as const, 'todo'),
        due: str(t.due),
        createdAt: num(t.createdAt, Date.now()),
      })),
    milestones: arr<Record<string, unknown>>(r.milestones)
      .filter((m) => m && typeof m.id === 'string')
      .map((m) => ({ id: m.id as string, title: str(m.title), due: str(m.due), done: bool(m.done) })),
    archived: bool(r.archived),
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
  };
}

export function normaliseApplication(raw: unknown): Application | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  return {
    id: r.id,
    company: str(r.company),
    role: str(r.role),
    url: str(r.url),
    appliedOn: str(r.appliedOn),
    location: str(r.location),
    arrangement: oneOf(r.arrangement, ['', 'onsite', 'hybrid', 'remote'] as const, ''),
    compensation: str(r.compensation),
    status: oneOf(r.status, APPLICATION_STATUSES, 'interested'),
    interviews: arr<Record<string, unknown>>(r.interviews)
      .filter((i) => i && typeof i.id === 'string')
      .map((i) => ({ id: i.id as string, at: str(i.at), note: str(i.note) })),
    followUp: str(r.followUp),
    notes: str(r.notes),
    contact: str(r.contact),
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
  };
}

export function normaliseWorkspaceItem(raw: unknown): WorkspaceItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  return {
    id: r.id,
    kind: oneOf(r.kind, ['note', 'link'] as const, 'note'),
    title: str(r.title),
    body: str(r.body),
    url: str(r.url),
    pinned: bool(r.pinned),
    createdAt: num(r.createdAt, Date.now()),
    updatedAt: num(r.updatedAt, Date.now()),
  };
}

/** Thin long strokes before saving so documents stay small. */
export function compactStroke(s: StrokeObj): StrokeObj {
  return { ...s, points: simplifyPoints(s.points, Math.max(0.5, s.size * 0.12)) };
}
