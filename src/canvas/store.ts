import { db, deleteWithAssets, putMany, putOne } from '../data/db';
import { base64ToBuffer, bufferToBase64, BackupError, type AssetJson } from '../data/backup';
import { normaliseCanvas } from '../data/migrations';
import type { Asset } from '../data/types';
import { useSession } from '../state/session';
import { assetIds, contentBounds, newCanvas, uid, type CanvasDoc } from './model';
import { cachedImage, relatedAssets } from './assets';
import { fitView, renderDocument } from './render';

/** Canvases, newest first. */
export async function listCanvases(): Promise<CanvasDoc[]> {
  const all = await (await db()).getAll('canvases');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getCanvas(id: string): Promise<CanvasDoc | undefined> {
  return (await db()).get('canvases', id);
}

function bumpDesk() {
  const s = useSession.getState();
  s.set({ sketchVersion: s.sketchVersion + 1 });
}

export async function saveCanvas(doc: CanvasDoc) {
  await putOne('canvases', doc);
  bumpDesk();
}

export async function createCanvas(name?: string): Promise<CanvasDoc> {
  const existing = await listCanvases();
  const doc = newCanvas(name ?? `Canvas ${existing.length + 1}`);
  await saveCanvas(doc);
  return doc;
}

export async function duplicateCanvas(doc: CanvasDoc): Promise<CanvasDoc> {
  const now = Date.now();
  const copy: CanvasDoc = { ...structuredClone(doc), id: uid(), name: `${doc.name} copy`, createdAt: now, updatedAt: now };
  await saveCanvas(copy);
  return copy;
}

/** Asset ids still used by anything other than the given canvas. */
async function assetsInUseElsewhere(exceptCanvas: string): Promise<Set<string>> {
  const d = await db();
  const used = new Set<string>();
  for (const c of await d.getAll('canvases')) if (c.id !== exceptCanvas) assetIds(c.objects).forEach((a) => used.add(a));
  for (const j of await d.getAll('journal')) for (const p of j.pages) assetIds(p.objects).forEach((a) => used.add(a));
  for (const m of await d.getAll('memories')) {
    if (m.asset) used.add(m.asset);
    if (m.original) used.add(m.original);
    if (m.ink) assetIds(m.ink).forEach((a) => used.add(a));
  }
  return new Set(await relatedAssets([...used]));
}

/** Delete a canvas and the images only it used, in one transaction. */
export async function deleteCanvas(doc: CanvasDoc) {
  const mine = await relatedAssets(assetIds(doc.objects));
  const elsewhere = await assetsInUseElsewhere(doc.id);
  await deleteWithAssets(
    'canvases',
    doc.id,
    mine.filter((a) => !elsewhere.has(a)),
  );
  bumpDesk();
}

// Rendering for lists, the desk and export ---------------------------------------

/** Render a document's content (or an empty page) to a new canvas. */
export function renderToCanvas(doc: CanvasDoc, width: number, height: number, onImage?: () => void, margin = 24): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const bounds = contentBounds(doc.objects) ?? { x: 0, y: 0, w: width, h: height };
  const view = fitView(bounds, width, height, margin, 2);
  renderDocument(ctx, doc, view, width, height, 1, (id) => cachedImage(id, onImage));
  return c;
}

export function thumbnailOf(doc: CanvasDoc): string | undefined {
  try {
    return renderToCanvas(doc, 512, 362).toDataURL('image/jpeg', 0.82);
  } catch {
    return undefined;
  }
}

/** PNG of everything on the canvas at a generous resolution. */
export async function exportPng(doc: CanvasDoc): Promise<Blob> {
  const b = contentBounds(doc.objects) ?? { x: 0, y: 0, w: 1200, h: 800 };
  // About 2× the drawn size, capped so iPad Safari's canvas limit is safe.
  const scale = Math.min(2, 4096 / Math.max(b.w + 96, b.h + 96));
  const w = Math.round((b.w + 96) * scale);
  const h = Math.round((b.h + 96) * scale);
  // Make sure every image is decoded before drawing.
  await Promise.all(
    assetIds(doc.objects).map(
      (id) => new Promise<void>((resolve) => (cachedImage(id, () => resolve()) ? resolve() : undefined)),
    ),
  );
  const c = renderToCanvas(doc, w, h, undefined, 48 * scale);
  return new Promise((resolve, reject) => c.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('export'))), 'image/png'));
}

export function safeFileName(name: string): string {
  return (name.trim() || 'canvas').replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').slice(0, 60).toLowerCase() || 'canvas';
}

// Editable project files -----------------------------------------------------------

export const PROJECT_KIND = 'sanctum-canvas';

export interface CanvasProject {
  kind: typeof PROJECT_KIND;
  version: 1;
  exportedAt: string;
  doc: CanvasDoc;
  assets: AssetJson[];
}

export async function exportProject(doc: CanvasDoc): Promise<CanvasProject> {
  const d = await db();
  const ids = await relatedAssets(assetIds(doc.objects));
  const assets: AssetJson[] = [];
  for (const id of ids) {
    const a = await d.get('assets', id);
    if (a) assets.push({ ...a, data: bufferToBase64(a.data) });
  }
  const { thumbnail: _thumb, ...rest } = doc;
  return { kind: PROJECT_KIND, version: 1, exportedAt: new Date().toISOString(), doc: rest as CanvasDoc, assets };
}

/** Read a project file into a new canvas (fresh id, so it never overwrites). */
export async function importProject(value: unknown): Promise<CanvasDoc> {
  const v = value as Partial<CanvasProject> | null;
  if (!v || v.kind !== PROJECT_KIND || v.version !== 1) throw new BackupError('This is not a Sanctum canvas file.');
  const doc = normaliseCanvas(v.doc);
  if (!doc || !Array.isArray(v.assets)) throw new BackupError('The canvas file is damaged.');
  const assets: Asset[] = [];
  for (const a of v.assets) {
    if (!a || typeof a.id !== 'string' || typeof a.data !== 'string' || !/^image\//.test(String(a.mime)))
      throw new BackupError('The canvas file is damaged.');
    assets.push({ ...a, data: base64ToBuffer(a.data) });
  }
  const now = Date.now();
  const fresh: CanvasDoc = { ...doc, id: uid(), createdAt: now, updatedAt: now };
  if (assets.length) await putMany('assets', assets);
  fresh.thumbnail = thumbnailOf(fresh);
  await saveCanvas(fresh);
  return fresh;
}
