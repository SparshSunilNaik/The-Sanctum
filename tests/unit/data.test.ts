import { beforeEach, describe, expect, it } from 'vitest';
import { openDB } from 'idb';
import { DB_NAME, db, deleteWithAssets, getOne, listAll, putMany, putOne, resetDbConnection } from '../../src/data/db';
import { normaliseApplication, normaliseCanvas, normaliseJournal, normaliseMemory, normaliseProject, sketchToCanvas, LEGACY_PAGE } from '../../src/data/migrations';
import { describeStorageError, useSaveState } from '../../src/data/saveState';
import { formatBytes, usageRatio } from '../../src/data/storage';

async function wipe() {
  await resetDbConnection();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

describe('schema migration v1 → v2', () => {
  beforeEach(wipe);

  it('upgrades an existing v1 database without losing anything', async () => {
    const v1 = await openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore('kv');
        d.createObjectStore('sketches', { keyPath: 'id' });
        d.createObjectStore('journal', { keyPath: 'id' });
        d.createObjectStore('books', { keyPath: 'id' });
      },
    });
    await v1.put('journal', { id: 'j1', createdAt: 1, updatedAt: 1, title: 'First', body: 'The valley at dawn.' });
    await v1.put('sketches', {
      id: 's1',
      createdAt: 2,
      updatedAt: 3,
      strokes: [{ tool: 'ink', color: '#111', size: 0.003, points: [{ x: 0.5, y: 0.5, p: 0.7 }, { x: 0.6, y: 0.5, p: 0.7 }] }],
    });
    await v1.put('books', { id: 'b1', title: 'The Living Mountain', author: '', status: 'want', note: '', addedAt: 1 });
    await v1.put('kv', { time: 'night' }, 'prefs');
    v1.close();

    const d = await db();
    expect(d.version).toBe(2);
    const entry = (await getOne('journal', 'j1'))!;
    expect(entry.v).toBe(2);
    expect(entry.pages[0].text).toBe('The valley at dawn.');
    const canvases = await listAll('canvases');
    expect(canvases).toHaveLength(1);
    expect(canvases[0].name).toBe('Sketchbook page 1');
    const stroke = canvases[0].objects[0];
    expect(stroke.type === 'stroke' && stroke.points[0].x).toBe(0.5 * LEGACY_PAGE.w);
    // The archive and everything else stay put.
    expect(await d.count('sketches')).toBe(1);
    expect(await d.count('books')).toBe(1);
    expect(await d.get('kv', 'prefs')).toEqual({ time: 'night' });
  });

  it('opens a fresh database at the current version', async () => {
    const d = await db();
    expect([...d.objectStoreNames].sort()).toEqual(
      ['applications', 'assets', 'books', 'canvases', 'journal', 'kv', 'memories', 'projects', 'sketches', 'workspace'].sort(),
    );
  });
});

describe('collections', () => {
  beforeEach(wipe);

  it('writes in transactions and tracks save state', async () => {
    await putMany('projects', [normaliseProject({ id: 'p1', name: 'Sanctum' })!, normaliseProject({ id: 'p2', name: 'Robot arm' })!]);
    expect((await listAll('projects')).map((p) => p.name).sort()).toEqual(['Robot arm', 'Sanctum']);
    expect(useSaveState.getState().pending).toBe(0);
    expect(useSaveState.getState().lastSaved).toBeGreaterThan(0);
  });

  it('deletes a record together with the images it owns', async () => {
    await putOne('memories', normaliseMemory({ id: 'm1', kind: 'photo', asset: 'a1', original: 'a0' })!);
    for (const id of ['a0', 'a1', 'keep'])
      await putOne('assets', { id, mime: 'image/jpeg', width: 1, height: 1, data: new ArrayBuffer(4), role: 'display', createdAt: 0 });
    await deleteWithAssets('memories', 'm1', ['a0', 'a1']);
    expect(await getOne('memories', 'm1')).toBeUndefined();
    expect((await listAll('assets')).map((a) => a.id)).toEqual(['keep']);
  });
});

describe('normalisers', () => {
  it('repair or reject stored records', () => {
    expect(normaliseCanvas(null)).toBeNull();
    const c = normaliseCanvas({ id: 'c', objects: [{ id: 'o', type: 'stroke', layer: 'missing', points: [] }], view: { zoom: 400 } })!;
    expect(c.layers).toHaveLength(1);
    expect(c.objects[0].layer).toBe(c.layers[0].id);
    expect(c.view.zoom).toBe(8);
    expect(normaliseJournal({ id: 'j', v: 2, pages: [] })!.pages).toHaveLength(1);
    expect(normaliseApplication({ id: 'a', status: 'hired' })!.status).toBe('interested');
    expect(normaliseMemory({ id: 'm', w: 50 })!.w).toBe(2.4);
  });

  it('turn old sketch pages into canvases', () => {
    const doc = sketchToCanvas({ id: 's', createdAt: 1, updatedAt: 1, strokes: [{ tool: 'eraser', color: '#000', size: 0.01, points: [{ x: 0, y: 1, p: 1 }] }] }, 2);
    expect(doc.name).toBe('Sketchbook page 3');
    const s = doc.objects[0];
    expect(s.type === 'stroke' && s.tool).toBe('erase');
    expect(s.type === 'stroke' && s.points[0].y).toBe(LEGACY_PAGE.h);
  });
});

describe('storage helpers', () => {
  it('explain failures in plain words', () => {
    expect(describeStorageError({ name: 'QuotaExceededError' })).toMatch(/out of space/);
    expect(describeStorageError(new Error('x'))).toMatch(/could not be saved/);
  });
  it('format sizes and ratios', () => {
    expect(formatBytes(1536)).toBe('2 KB');
    expect(formatBytes(5 * 1024 ** 2)).toBe('5.0 MB');
    expect(usageRatio({ used: 50, quota: 100, persisted: false })).toBe(0.5);
    expect(usageRatio({ used: 50, quota: 0, persisted: false })).toBe(0);
  });
});
