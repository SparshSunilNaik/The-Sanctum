import { beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, getOne, putMany, resetDbConnection } from '../../src/data/db';
import {
  allTags,
  cleanTag,
  dayKey,
  deleteEntry,
  entriesToHtml,
  filterEntries,
  isEmpty,
  listEntries,
  monthGrid,
  newEntry,
  NO_FILTER,
  preview,
  saveEntry,
} from '../../src/journal/store';
import { PROMPTS, randomPrompt } from '../../src/journal/prompts';
import type { Asset, JournalEntry } from '../../src/data/types';

async function wipe() {
  await resetDbConnection();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

function entry(text: string, extra: Partial<JournalEntry> = {}, at = Date.UTC(2026, 10, 3, 12)): JournalEntry {
  const e = newEntry(at);
  e.pages[0].text = text;
  return { ...e, ...extra };
}

describe('journal search and filters', () => {
  const list = [
    entry('Walked to the ridge in fog', { title: 'Ridge', tags: ['walks'] }),
    entry('Rain all afternoon, read by the fire', { tags: ['reading', 'rain'], bookmarked: true }, Date.UTC(2026, 10, 5, 12)),
    entry('', { title: 'Letter to M' }),
  ];

  it('matches every word across title, text and tags', () => {
    expect(filterEntries(list, { ...NO_FILTER, query: 'fog ridge' })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTER, query: '#rain' })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTER, query: 'letter' })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTER, query: 'nothing-here' })).toHaveLength(0);
  });

  it('filters by tag, bookmark and day', () => {
    expect(filterEntries(list, { ...NO_FILTER, tag: 'walks' })).toHaveLength(1);
    expect(filterEntries(list, { ...NO_FILTER, bookmarked: true })[0].tags).toContain('rain');
    expect(filterEntries(list, { ...NO_FILTER, day: dayKey(Date.UTC(2026, 10, 5, 12)) })).toHaveLength(1);
  });

  it('lists tags by use and tidies typed ones', () => {
    expect(allTags(list)).toEqual(['rain', 'reading', 'walks']);
    expect(cleanTag('  #Long Walks! ')).toBe('long-walks');
  });

  it('previews words, or says the page is handwritten', () => {
    expect(preview(entry('a '.repeat(80)), 20)).toHaveLength(20);
    const ink = entry('');
    ink.pages[0].objects = [{ id: 's', layer: 'l', type: 'stroke', tool: 'pen', color: '#000', size: 2, opacity: 1, points: [{ x: 0, y: 0, p: 1 }] }];
    expect(preview(ink)).toBe('Handwritten');
    expect(isEmpty(entry(''))).toBe(true);
    expect(isEmpty(ink)).toBe(false);
  });

  it('builds a Monday-first month grid', () => {
    const weeks = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(weeks[0][0]).toBeNull();
    expect(weeks[0][1]?.getDate()).toBe(1);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('offers prompts without repeating the last one', () => {
    for (let i = 0; i < 20; i++) expect(randomPrompt(PROMPTS[0])).not.toBe(PROMPTS[0]);
  });
});

describe('journal storage', () => {
  beforeEach(wipe);

  it('saves newest first and deletes an entry with its pictures', async () => {
    const asset = (id: string, role: Asset['role'], parent?: string): Asset => ({ id, mime: 'image/jpeg', width: 1, height: 1, data: new ArrayBuffer(4), role, parent, createdAt: 1 });
    await putMany('assets', [asset('o', 'original'), asset('d', 'display', 'o')]);
    const older = entry('older', {}, 1000);
    const newer = entry('newer', {}, 2000);
    newer.pages[0].objects = [{ id: 'i', layer: 'l', type: 'image', x: 0, y: 0, w: 10, h: 10, asset: 'd' }];
    await saveEntry(older);
    await saveEntry(newer);
    expect((await listEntries()).map((e) => e.pages[0].text)).toEqual(['newer', 'older']);
    await deleteEntry(newer);
    expect(await getOne('assets', 'd')).toBeUndefined();
    expect(await getOne('assets', 'o')).toBeUndefined();
    expect(await listEntries()).toHaveLength(1);
  });

  it('exports readable, escaped HTML', async () => {
    const html = await entriesToHtml([entry('<script>alert(1)</script> & more', { title: 'A <b> day' })], 'My journal');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('A &lt;b&gt; day');
  });
});
