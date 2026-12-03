import { beforeEach, describe, expect, it } from 'vitest';
import { isLocked, LockError, lockText, unlockText } from '../../src/data/lockbox';
import { DB_NAME, putMany, resetDbConnection } from '../../src/data/db';
import { memoriesJson, notesMarkdown, projectsMarkdown, storageSummary, formatBytes } from '../../src/data/exports';
import { newProject, newTask, newMilestone, saveProject } from '../../src/study/projects';
import { newDeskItem, saveDeskItem } from '../../src/study/desk';
import { newMemory } from '../../src/memories/store';
import type { Asset } from '../../src/data/types';

// Few iterations keep the tests quick; real backups use LOCK_ITERATIONS.
const FAST = 10_000;

describe('locked backups', () => {
  it('round-trips with the right passphrase', async () => {
    const plain = JSON.stringify({ app: 'sanctum', note: 'Fog on the ridge — ünïcode ✓' });
    const locked = await lockText(plain, 'correct horse battery', FAST);
    expect(isLocked(locked)).toBe(true);
    expect(JSON.stringify(locked)).not.toContain('Fog on the ridge');
    expect(await unlockText(JSON.parse(JSON.stringify(locked)), 'correct horse battery')).toBe(plain);
  });

  it('uses a fresh salt and nonce each time', async () => {
    const a = await lockText('same', 'passphrase!', FAST);
    const b = await lockText('same', 'passphrase!', FAST);
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
    expect(a.data).not.toBe(b.data);
  });

  it('refuses a wrong passphrase', async () => {
    const locked = await lockText('secret', 'passphrase one', FAST);
    await expect(unlockText(locked, 'passphrase two')).rejects.toThrow('That passphrase does not open this backup.');
  });

  it('notices tampering with the header or the data', async () => {
    const locked = await lockText('secret', 'passphrase one', FAST);
    await expect(unlockText({ ...locked, createdAt: '2000-01-01T00:00:00.000Z' }, 'passphrase one')).rejects.toBeInstanceOf(LockError);
    const flipped = locked.data[5] === 'A' ? 'B' : 'A';
    await expect(unlockText({ ...locked, data: locked.data.slice(0, 5) + flipped + locked.data.slice(6) }, 'passphrase one')).rejects.toBeInstanceOf(LockError);
    await expect(unlockText({ ...locked, kdf: { ...locked.kdf, iterations: 1e9 } }, 'passphrase one')).rejects.toThrow('damaged');
  });

  it('asks for a long enough passphrase', async () => {
    await expect(lockText('x', 'short')).rejects.toThrow('at least 8');
  });

  it('recognises only locked backups', () => {
    expect(isLocked({ app: 'sanctum', version: 2 })).toBe(false);
    expect(isLocked(null)).toBe(false);
  });
});

describe('feature exports', () => {
  beforeEach(async () => {
    await resetDbConnection();
    await new Promise<void>((r) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = req.onerror = req.onblocked = () => r();
    });
  });

  it('writes projects and desk notes as Markdown', async () => {
    await saveProject(newProject({ name: 'Mount', tasks: [newTask('Bearings', { status: 'done' }), newTask('Base', { due: '2026-05-01' })], milestones: [newMilestone('First light')], notes: 'Heavy.' }));
    const md = await projectsMarkdown();
    expect(md).toContain('## Mount');
    expect(md).toContain('- [x] Bearings');
    expect(md).toContain('- [ ] Base (due 2026-05-01)');
    expect(md).toContain('- [ ] First light');
    await saveDeskItem(newDeskItem('note', { body: 'Tripod' }));
    await saveDeskItem(newDeskItem('link', { title: 'Chart', url: 'https://example.com' }));
    const notes = await notesMarkdown();
    expect(notes).toContain('Tripod');
    expect(notes).toContain('- [Chart](https://example.com)');
  });

  it('exports memories with their pictures, and sums up storage', async () => {
    const asset = (id: string, role: Asset['role'], parent?: string): Asset => ({ id, mime: 'image/jpeg', width: 1, height: 1, data: new ArrayBuffer(1000), role, parent, createdAt: 1 });
    await putMany('assets', [asset('o', 'original'), asset('d', 'display', 'o')]);
    await putMany('memories', [newMemory('photo', { asset: 'd', original: 'o' })]);
    const m = await memoriesJson();
    expect(m.memories).toHaveLength(1);
    expect(m.assets.map((a) => a.id).sort()).toEqual(['d', 'o']);
    const s = await storageSummary();
    expect(s.pictures).toBe(2000);
    expect(s.counts.memories).toBe(1);
    expect(formatBytes(2000)).toBe('2 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
