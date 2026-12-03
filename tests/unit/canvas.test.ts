import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, putMany, putOne, resetDbConnection, getOne } from '../../src/data/db';
import { History } from '../../src/canvas/history';
import { fitView, isDark, strokeOutline, strokeWidth, visibleWorld } from '../../src/canvas/render';
import { newCanvas, type StrokeObj } from '../../src/canvas/model';
import { deleteCanvas, duplicateCanvas, exportProject, importProject, listCanvases, safeFileName } from '../../src/canvas/store';
import { relatedAssets } from '../../src/canvas/assets';
import type { Asset } from '../../src/data/types';

async function wipe() {
  await resetDbConnection();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

const stroke = (points: [number, number, number][], tool: StrokeObj['tool'] = 'pen'): StrokeObj => ({
  id: 's',
  layer: 'l',
  type: 'stroke',
  tool,
  color: '#000',
  size: 4,
  opacity: 1,
  points: points.map(([x, y, p]) => ({ x, y, p })),
});

const asset = (id: string, role: Asset['role'], parent?: string): Asset => ({
  id,
  mime: 'image/png',
  width: 1,
  height: 1,
  data: new Uint8Array([1, 2, 3]).buffer,
  role,
  parent,
  createdAt: 1,
});

describe('stroke geometry', () => {
  it('gets wider with pressure for the pen, not for the marker', () => {
    expect(strokeWidth({ tool: 'pen', size: 4 }, 1)).toBeGreaterThan(strokeWidth({ tool: 'pen', size: 4 }, 0.1));
    expect(strokeWidth({ tool: 'marker', size: 4 }, 1)).toBe(strokeWidth({ tool: 'marker', size: 4 }, 0.1));
  });

  it('builds a closed outline around the path', () => {
    const s = stroke([
      [0, 0, 0.5],
      [10, 0, 0.5],
      [20, 0, 0.5],
      [30, 0, 0.5],
    ]);
    const poly = strokeOutline(s);
    expect(poly).toHaveLength(8);
    // Left edge on one side of the line, right edge on the other.
    expect(poly[1].y).toBeGreaterThan(0);
    expect(poly[6].y).toBeLessThan(0);
  });

  it('fits a rectangle into a view and reads it back', () => {
    const v = fitView({ x: 100, y: 50, w: 200, h: 100 }, 800, 600, 0);
    expect(v.zoom).toBeCloseTo(4);
    const world = visibleWorld(v, 800, 600);
    expect(world.x + world.w / 2).toBeCloseTo(200);
    expect(world.y + world.h / 2).toBeCloseTo(100);
  });

  it('knows dark paper', () => {
    expect(isDark('#2b2e33')).toBe(true);
    expect(isDark('#f4eee2')).toBe(false);
  });
});

describe('undo history', () => {
  it('undoes and redoes snapshots, and forgets redo after a new change', () => {
    const h = new History();
    const a = { objects: [], layers: [] };
    const b = { objects: [stroke([[0, 0, 1]])], layers: [] };
    h.push(a);
    expect(h.undo(b)).toBe(a);
    expect(h.canRedo).toBe(true);
    expect(h.redo(a)).toBe(b);
    h.push(b);
    expect(h.canRedo).toBe(false);
  });
});

describe('canvas storage', () => {
  beforeEach(wipe);

  it('duplicates, lists newest first and deletes only unshared images', async () => {
    await putMany('assets', [asset('orig', 'original'), asset('disp', 'display', 'orig'), asset('thumb', 'thumb', 'orig')]);
    const doc = { ...newCanvas('Valley'), updatedAt: 1 };
    doc.objects = [{ id: 'i', layer: doc.layers[0].id, type: 'image', x: 0, y: 0, w: 10, h: 10, asset: 'disp' }];
    await putOne('canvases', doc);
    expect(await relatedAssets(['disp'])).toEqual(expect.arrayContaining(['orig', 'disp', 'thumb']));

    const copy = await duplicateCanvas(doc);
    expect((await listCanvases())[0].id).toBe(copy.id);

    // The copy still uses the image, so deleting the original keeps it.
    await deleteCanvas(doc);
    expect(await getOne('assets', 'disp')).toBeTruthy();
    await deleteCanvas(copy);
    expect(await getOne('assets', 'disp')).toBeUndefined();
    expect(await getOne('assets', 'orig')).toBeUndefined();
    expect(await listCanvases()).toHaveLength(0);
  });

  it('round-trips an editable project file as a new canvas', async () => {
    await putMany('assets', [asset('orig', 'original'), asset('disp', 'display', 'orig')]);
    const doc = newCanvas('Map');
    doc.objects = [{ id: 'i', layer: doc.layers[0].id, type: 'image', x: 0, y: 0, w: 10, h: 10, asset: 'disp' }];
    const project = JSON.parse(JSON.stringify(await exportProject(doc)));
    expect(project.assets).toHaveLength(2);
    await wipe();
    const imported = await importProject(project);
    expect(imported.id).not.toBe(doc.id);
    expect(imported.name).toBe('Map');
    expect(new Uint8Array((await getOne('assets', 'disp'))!.data)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('refuses files that are not canvas projects', async () => {
    await expect(importProject({ kind: 'other' })).rejects.toThrow(/not a Sanctum canvas/);
    await expect(importProject({ kind: 'sanctum-canvas', version: 1, doc: {}, assets: [] })).rejects.toThrow(/damaged/);
  });

  it('makes safe file names', () => {
    expect(safeFileName('  My / valley: sketch!  ')).toBe('my-valley-sketch');
    expect(safeFileName('')).toBe('canvas');
  });
});
