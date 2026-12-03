import { db, deleteWithAssets, putMany, putOne } from '../data/db';
import { bufferToBase64 } from '../data/backup';
import type { JournalEntry, JournalPage, PaperStyle, PaperTone } from '../data/types';
import { assetIds, uid } from '../canvas/model';
import { relatedAssets, cachedImage } from '../canvas/assets';
import { renderDocument } from '../canvas/render';

/** Journal pages are 1000 units wide, like a notebook page. */
export const PAGE_W = 1000;
export const PAGE_H = 1400;

export const TONES: Record<PaperTone, { paper: string; ink: string; line: string; name: string }> = {
  cream: { paper: '#f4eee2', ink: '#2a241c', line: 'rgba(90, 120, 160, 0.22)', name: 'Cream' },
  white: { paper: '#fbfaf7', ink: '#22201d', line: 'rgba(90, 120, 160, 0.2)', name: 'White' },
  night: { paper: '#23262b', ink: '#e8e2d6', line: 'rgba(220, 210, 190, 0.14)', name: 'Night' },
};

export const PAPER_STYLES: { id: PaperStyle; name: string }[] = [
  { id: 'lined', name: 'Lined' },
  { id: 'plain', name: 'Plain' },
  { id: 'dotted', name: 'Dotted' },
  { id: 'grid', name: 'Grid' },
];

export function newPage(): JournalPage {
  return { id: uid(), text: '', objects: [] };
}

export function newEntry(now = Date.now(), last?: Pick<JournalEntry, 'paper' | 'tone'>): JournalEntry {
  return {
    id: uid(),
    v: 2,
    createdAt: now,
    updatedAt: now,
    title: '',
    pages: [newPage()],
    tags: [],
    bookmarked: false,
    paper: last?.paper ?? 'lined',
    tone: last?.tone ?? 'cream',
  };
}

/** Entries, newest first. */
export async function listEntries(): Promise<JournalEntry[]> {
  const all = await (await db()).getAll('journal');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export const saveEntry = (e: JournalEntry) => putOne('journal', e);

export async function deleteEntry(e: JournalEntry) {
  const ids = await relatedAssets(e.pages.flatMap((p) => assetIds(p.objects)));
  await deleteWithAssets('journal', e.id, ids);
}

export function isEmpty(e: JournalEntry): boolean {
  return !e.title.trim() && e.pages.every((p) => !p.text.trim() && !p.objects.length);
}

/** Plain words of an entry (for search and previews). */
export function entryText(e: JournalEntry): string {
  return e.pages.map((p) => p.text).join('\n\n');
}

export function preview(e: JournalEntry, n = 90): string {
  const t = entryText(e).replace(/\s+/g, ' ').trim();
  if (t) return t.length > n ? `${t.slice(0, n - 1)}…` : t;
  return e.pages.some((p) => p.objects.length) ? 'Handwritten' : 'Empty page';
}

export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface JournalFilter {
  query: string;
  tag: string | null;
  bookmarked: boolean;
  day: string | null;
}

export const NO_FILTER: JournalFilter = { query: '', tag: null, bookmarked: false, day: null };

/** Search titles, words and tags; every word of the query must appear. */
export function filterEntries(entries: JournalEntry[], f: JournalFilter): JournalEntry[] {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((e) => {
    if (f.bookmarked && !e.bookmarked) return false;
    if (f.tag && !e.tags.includes(f.tag)) return false;
    if (f.day && dayKey(e.createdAt) !== f.day) return false;
    if (!words.length) return true;
    const hay = `${e.title}\n${entryText(e)}\n${e.tags.map((t) => `#${t}`).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w.replace(/^#/, '')));
  });
}

export function allTags(entries: JournalEntry[]): string[] {
  const count = new Map<string, number>();
  for (const e of entries) for (const t of e.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a.localeCompare(b));
}

/** Tidy a typed tag: lower-case words joined with dashes, no #. */
export function cleanTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .slice(0, 32);
}

export function daysWithEntries(entries: JournalEntry[]): Set<string> {
  return new Set(entries.map((e) => dayKey(e.createdAt)));
}

/** Weeks of a month for a calendar: null pads days outside the month. Monday first. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const pad = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: pad }, () => null);
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// Export -----------------------------------------------------------------------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function formatDate(t: number, withTime = true): string {
  return new Date(t).toLocaleString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}

async function waitForImages(ids: string[]) {
  await Promise.all(ids.map((id) => new Promise<void>((resolve) => (cachedImage(id, () => resolve()) ? resolve() : undefined))));
}

/** A page's handwriting as a transparent PNG data URL (or null if none). */
export async function inkImage(page: JournalPage, width = 1000, paper = '#ffffff'): Promise<string | null> {
  if (!page.objects.length) return null;
  await waitForImages(assetIds(page.objects));
  const c = document.createElement('canvas');
  const scale = width / PAGE_W;
  c.width = width;
  c.height = Math.round(PAGE_H * scale);
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const doc = { background: 'blank' as const, paper, layers: [{ id: 'ink', name: 'Ink', visible: true, locked: false }], objects: page.objects.map((o) => ({ ...o, layer: 'ink' })) };
  renderDocument(ctx, doc, { x: 0, y: 0, zoom: scale }, c.width, c.height, 1, (id) => cachedImage(id), { background: false });
  return c.toDataURL('image/png');
}

/**
 * A self-contained, printable HTML file of entries: words as text, handwriting
 * as images. Opens in any browser; nothing loads from the internet.
 */
export async function entriesToHtml(entries: JournalEntry[], title: string): Promise<string> {
  const parts: string[] = [];
  for (const e of [...entries].sort((a, b) => a.createdAt - b.createdAt)) {
    const tone = TONES[e.tone];
    const pages: string[] = [];
    for (const p of e.pages) {
      const ink = await inkImage(p, 1000, tone.paper);
      pages.push(
        `<div class="page" style="background:${tone.paper};color:${tone.ink}">${p.text ? `<div class="text">${esc(p.text)}</div>` : ''}${ink ? `<img class="ink" src="${ink}" alt="Handwriting">` : ''}</div>`,
      );
    }
    parts.push(
      `<article><p class="date">${esc(formatDate(e.createdAt))}${e.bookmarked ? ' · ★' : ''}</p>${e.title ? `<h2>${esc(e.title)}</h2>` : ''}${e.tags.length ? `<p class="tags">${e.tags.map((t) => `#${esc(t)}`).join(' ')}</p>` : ''}${pages.join('')}</article>`,
    );
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
body{margin:0;padding:32px 16px;background:#e9e4da;font-family:Georgia,'Iowan Old Style',serif;color:#2a241c}
main{max-width:760px;margin:0 auto}h1{font-weight:400;font-size:30px}
article{margin:0 0 56px}.date{font-size:13px;letter-spacing:.06em;text-transform:uppercase;opacity:.6;margin:0}
h2{font-weight:400;font-size:26px;margin:6px 0}.tags{font-size:13px;opacity:.6;margin:0 0 8px}
.page{position:relative;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.12);margin:14px 0;aspect-ratio:1000/1400;overflow:hidden}
.text{position:absolute;inset:6.8% 7% 5% 9%;white-space:pre-wrap;font-size:clamp(13px,2.4vw,18px);line-height:1.7}
.ink{position:absolute;inset:0;width:100%;height:100%}
@media print{body{background:none;padding:0}.page{box-shadow:none;break-inside:avoid}}
</style></head><body><main><h1>${esc(title)}</h1>${parts.join('')}</main></body></html>`;
}

export const JOURNAL_KIND = 'sanctum-journal';

/** The whole journal, editable, with its pictures (for keeping or moving). */
export async function exportJournalJson(entries: JournalEntry[]) {
  const d = await db();
  const ids = await relatedAssets(entries.flatMap((e) => e.pages.flatMap((p) => assetIds(p.objects))));
  const assets = [];
  for (const id of ids) {
    const a = await d.get('assets', id);
    if (a) assets.push({ ...a, data: bufferToBase64(a.data) });
  }
  return { kind: JOURNAL_KIND, version: 1, exportedAt: new Date().toISOString(), entries, assets };
}

/** For tests and restores: write many entries at once. */
export const saveEntries = (list: JournalEntry[]) => putMany('journal', list);
