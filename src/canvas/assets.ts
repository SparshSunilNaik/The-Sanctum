import { db, putMany } from '../data/db';
import type { Asset } from '../data/types';
import { uid } from './model';

/**
 * Image assets: the original file is kept untouched for export and backup;
 * a display copy (at most DISPLAY_MAX px on its long side) is what canvases,
 * journal pages and the memory wall draw; a small thumb serves lists and 3D.
 */
export const DISPLAY_MAX = 2048;
export const THUMB_MAX = 384;

export interface ImportedImage {
  original: Asset;
  display: Asset;
  thumb: Asset;
}

async function decode(blob: Blob): Promise<ImageBitmap> {
  // Respect EXIF orientation from cameras.
  return createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
}

function scaled(w: number, h: number, max: number) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

async function encode(bitmap: ImageBitmap, w: number, h: number, mime: string, quality: number): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), mime, quality));
}

/** Does the bitmap use transparency? (Checked on a small copy.) */
function hasAlpha(bitmap: ImageBitmap): boolean {
  const c = document.createElement('canvas');
  const { w, h } = scaled(bitmap.width, bitmap.height, 64);
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

export class ImageImportError extends Error {}

/** Read an image file into three assets (not yet saved). */
export async function prepareImage(file: Blob): Promise<ImportedImage> {
  if (!/^image\//.test(file.type)) throw new ImageImportError('That file is not an image.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(file);
  } catch {
    throw new ImageImportError('This image could not be opened (HEIC photos may need converting to JPEG first).');
  }
  const now = Date.now();
  const alpha = hasAlpha(bitmap);
  const mime = alpha ? 'image/png' : 'image/jpeg';
  const d = scaled(bitmap.width, bitmap.height, DISPLAY_MAX);
  const t = scaled(bitmap.width, bitmap.height, THUMB_MAX);
  const [displayBlob, thumbBlob] = await Promise.all([encode(bitmap, d.w, d.h, mime, 0.86), encode(bitmap, t.w, t.h, mime, 0.8)]);
  const original: Asset = {
    id: uid(),
    mime: file.type,
    width: bitmap.width,
    height: bitmap.height,
    data: await file.arrayBuffer(),
    role: 'original',
    createdAt: now,
  };
  bitmap.close();
  return {
    original,
    display: { id: uid(), mime, width: d.w, height: d.h, data: await displayBlob.arrayBuffer(), role: 'display', parent: original.id, createdAt: now },
    thumb: { id: uid(), mime, width: t.w, height: t.h, data: await thumbBlob.arrayBuffer(), role: 'thumb', parent: original.id, createdAt: now },
  };
}

/** Import and store an image; resolves with its three assets. */
export async function importImage(file: Blob): Promise<ImportedImage> {
  const img = await prepareImage(file);
  await putMany('assets', [img.original, img.display, img.thumb]);
  return img;
}

export async function getAsset(id: string): Promise<Asset | undefined> {
  return (await db()).get('assets', id);
}

/** Every asset id that belongs to the given ones (originals, thumbs, display copies). */
export async function relatedAssets(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const all = await (await db()).getAll('assets');
  const want = new Set(ids);
  // Walk up to originals, then down to every derived copy.
  for (const a of all) if (want.has(a.id) && a.parent) want.add(a.parent);
  for (const a of all) if (a.parent && want.has(a.parent)) want.add(a.id);
  return [...want];
}

// Decoded image cache ----------------------------------------------------------

const cache = new Map<string, ImageBitmap | 'loading' | 'missing'>();
const waiting = new Set<() => void>();

/**
 * A decoded image for drawing, or null while it loads (the callback fires
 * once it is ready, so the canvas can redraw).
 */
export function cachedImage(id: string, onReady?: () => void): ImageBitmap | null {
  const hit = cache.get(id);
  if (hit && hit !== 'loading' && hit !== 'missing') return hit;
  if (onReady) waiting.add(onReady);
  if (!hit) {
    cache.set(id, 'loading');
    void getAsset(id)
      .then(async (a) => {
        if (!a) return cache.set(id, 'missing');
        cache.set(id, await createImageBitmap(new Blob([a.data], { type: a.mime })));
      })
      .catch(() => cache.set(id, 'missing'))
      .finally(() => {
        const fns = [...waiting];
        waiting.clear();
        fns.forEach((f) => f());
      });
  }
  return null;
}

/** Forget decoded images (closing a heavy editor frees their memory). */
export function releaseImages(keep: string[] = []) {
  const k = new Set(keep);
  for (const [id, v] of cache) {
    if (k.has(id)) continue;
    if (typeof v === 'object') v.close();
    cache.delete(id);
  }
}

/** Object URL for an asset (for <img>), revoked by the caller. */
export async function assetUrl(id: string): Promise<string | null> {
  const a = await getAsset(id);
  return a ? URL.createObjectURL(new Blob([a.data], { type: a.mime })) : null;
}
