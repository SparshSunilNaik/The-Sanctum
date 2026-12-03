import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, getOne, putMany, resetDbConnection } from '../../src/data/db';
import { aspectOf, clampToWall, demoMemories, isDemo, newMemory, ownedAssets, useMemories, WALL } from '../../src/memories/store';
import { normaliseMemory } from '../../src/data/migrations';
import type { Asset } from '../../src/data/types';

async function wipe() {
  await resetDbConnection();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
  useMemories.setState({ items: [], loaded: false, version: 0 });
}

describe('memory wall layout', () => {
  it('sizes pieces by kind, photos by their picture', () => {
    expect(aspectOf({ kind: 'photo' }, 1.5)).toBe(1.5);
    expect(aspectOf({ kind: 'photo' })).toBe(0.75);
    expect(aspectOf({ kind: 'polaroid' })).toBeGreaterThan(1);
  });

  it('keeps pieces on the wall', () => {
    const p = clampToWall({ x: 10, y: -10, w: 0.5 }, 1);
    expect(p.x).toBeCloseTo(WALL.width / 2 - 0.25);
    expect(p.y).toBeCloseTo(-WALL.height / 2 + 0.25);
  });

  it('marks examples so they can be taken down together', () => {
    const demo = demoMemories();
    expect(demo.every(isDemo)).toBe(true);
    expect(demo.some((m) => m.asset)).toBe(false);
    expect(isDemo(newMemory('note'))).toBe(false);
  });

  it('survives a round trip through the normaliser', () => {
    const m = newMemory('photo', { asset: 'a', original: 'o', title: 'Lake', date: '2025-08-02' });
    expect(normaliseMemory(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(ownedAssets(m)).toEqual(['a', 'o']);
  });
});

describe('memory storage', () => {
  beforeEach(wipe);

  it('saves, loads in stacking order and removes with pictures', async () => {
    const asset = (id: string, role: Asset['role'], parent?: string): Asset => ({ id, mime: 'image/jpeg', width: 1, height: 1, data: new ArrayBuffer(2), role, parent, createdAt: 1 });
    await putMany('assets', [asset('o', 'original'), asset('d', 'display', 'o'), asset('t', 'thumb', 'o')]);
    const top = newMemory('photo', { z: 2, asset: 'd', original: 'o' });
    const bottom = newMemory('note', { z: 1 });
    await useMemories.getState().save(top);
    await useMemories.getState().save(bottom);
    useMemories.setState({ items: [], loaded: false });
    await useMemories.getState().load();
    expect(useMemories.getState().items.map((m) => m.id)).toEqual([bottom.id, top.id]);
    await useMemories.getState().remove(top);
    expect(await getOne('assets', 't')).toBeUndefined();
    expect(await getOne('memories', top.id)).toBeUndefined();
    expect(useMemories.getState().items).toHaveLength(1);
  });
});
