import { db } from './db';
import { bufferToBase64, downloadFile, type AssetJson } from './backup';
import { relatedAssets } from '../canvas/assets';
import { listCanvases, exportPng, exportProject, safeFileName } from '../canvas/store';
import { entriesToHtml, exportJournalJson, listEntries } from '../journal/store';
import { ownedAssets } from '../memories/store';
import { listProjects, TASK_COLUMNS } from '../study/projects';
import { applicationsToCsv, listApplications } from '../study/jobs';
import { listDeskItems, today } from '../study/desk';
import type { MemoryItem } from './types';

/**
 * One feature at a time, in formats other tools can open. The full backup
 * remains the way to move everything to another device.
 */

export interface FeatureExport {
  id: 'studio' | 'journal' | 'memories' | 'projects' | 'applications' | 'notes';
  name: string;
  detail: string;
  run: () => Promise<number>;
}

const stamp = () => today();

async function assetsJson(ids: string[]): Promise<AssetJson[]> {
  const d = await db();
  const out: AssetJson[] = [];
  for (const id of await relatedAssets(ids)) {
    const a = await d.get('assets', id);
    if (a) out.push({ ...a, data: bufferToBase64(a.data) });
  }
  return out;
}

export const MEMORIES_KIND = 'sanctum-memories';

export async function memoriesJson() {
  const memories = (await (await db()).getAll('memories')) as MemoryItem[];
  return { kind: MEMORIES_KIND, version: 1, exportedAt: new Date().toISOString(), memories, assets: await assetsJson(memories.flatMap(ownedAssets)) };
}

/** Projects as readable Markdown: tasks by column, milestones, notes, links. */
export async function projectsMarkdown(): Promise<string> {
  const list = await listProjects();
  const lines: string[] = ['# Projects', ''];
  for (const p of list) {
    lines.push(`## ${p.name || 'Untitled project'}${p.archived ? ' (archived)' : ''}`, '', `Status: ${p.status}`);
    if (p.description) lines.push('', p.description);
    if (p.repo) lines.push('', `Repository: ${p.repo}`);
    if (p.deploy) lines.push(`Live at: ${p.deploy}`);
    for (const col of TASK_COLUMNS) {
      const tasks = p.tasks.filter((t) => t.status === col.id);
      if (!tasks.length) continue;
      lines.push('', `### ${col.name}`, '');
      for (const t of tasks) lines.push(`- [${t.status === 'done' ? 'x' : ' '}] ${t.title}${t.due ? ` (due ${t.due})` : ''}`);
    }
    if (p.milestones.length) {
      lines.push('', '### Milestones', '');
      for (const m of p.milestones) lines.push(`- [${m.done ? 'x' : ' '}] ${m.title}${m.due ? ` (${m.due})` : ''}`);
    }
    if (p.notes) lines.push('', '### Notes', '', p.notes);
    lines.push('');
  }
  return lines.join('\n');
}

export async function notesMarkdown(): Promise<string> {
  const items = await listDeskItems();
  const notes = items.filter((i) => i.kind === 'note' && i.body.trim());
  const links = items.filter((i) => i.kind === 'link');
  const out = ['# Desk notes', ''];
  for (const n of notes) out.push(n.body.trim(), '', '---', '');
  if (links.length) {
    out.push('# Links', '');
    for (const l of links) out.push(`- [${l.title || l.url}](${l.url})`);
  }
  return out.join('\n');
}


export const FEATURE_EXPORTS: FeatureExport[] = [
  {
    id: 'studio',
    name: 'Studio canvases',
    detail: 'Each canvas as a picture (PNG) and as a file the Studio can open again',
    run: async () => {
      const list = await listCanvases();
      for (const doc of list) {
        const name = safeFileName(doc.name || 'canvas');
        const png = await exportPng(doc).catch(() => null);
        if (png) downloadFile(`${name}.png`, png, 'image/png');
        downloadFile(`${name}.sanctum-canvas.json`, JSON.stringify(await exportProject(doc)), 'application/json');
      }
      return list.length;
    },
  },
  {
    id: 'journal',
    name: 'Journal',
    detail: 'A readable page (HTML) with handwriting, and an editable copy (JSON)',
    run: async () => {
      const list = await listEntries();
      if (!list.length) return 0;
      downloadFile(`journal-${stamp()}.html`, await entriesToHtml(list, 'Journal'), 'text/html');
      downloadFile(`journal-${stamp()}.json`, JSON.stringify(await exportJournalJson(list)), 'application/json');
      return list.length;
    },
  },
  {
    id: 'memories',
    name: 'Memory wall',
    detail: 'Every piece with its original photos (JSON)',
    run: async () => {
      const m = await memoriesJson();
      if (!m.memories.length) return 0;
      downloadFile(`memories-${stamp()}.json`, JSON.stringify(m), 'application/json');
      return m.memories.length;
    },
  },
  {
    id: 'projects',
    name: 'Projects',
    detail: 'Tasks, milestones and notes as Markdown',
    run: async () => {
      const n = (await listProjects()).length;
      if (n) downloadFile(`projects-${stamp()}.md`, await projectsMarkdown(), 'text/markdown');
      return n;
    },
  },
  {
    id: 'applications',
    name: 'Applications',
    detail: 'The job tracker as CSV, for any spreadsheet',
    run: async () => {
      const list = await listApplications();
      if (list.length) downloadFile(`applications-${stamp()}.csv`, '﻿' + applicationsToCsv(list), 'text/csv;charset=utf-8');
      return list.length;
    },
  },
  {
    id: 'notes',
    name: 'Desk notes and links',
    detail: 'As Markdown',
    run: async () => {
      const n = (await listDeskItems()).length;
      if (n) downloadFile(`desk-notes-${stamp()}.md`, await notesMarkdown(), 'text/markdown');
      return n;
    },
  },
];

// Storage -------------------------------------------------------------------------------

export interface StorageSummary {
  used?: number;
  quota?: number;
  persisted?: boolean;
  /** Bytes of pictures kept (originals and their smaller copies). */
  pictures: number;
  counts: { canvases: number; journal: number; memories: number; projects: number; applications: number; notes: number; books: number };
  /** Running from the Home Screen (installed) rather than in a Safari tab. */
  installed: boolean;
}

export function isInstalled(): boolean {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
}

export async function storageSummary(): Promise<StorageSummary> {
  const d = await db();
  let pictures = 0;
  let cursor = await d.transaction('assets').store.openCursor();
  while (cursor) {
    pictures += cursor.value.data.byteLength;
    cursor = await cursor.continue();
  }
  const s = navigator.storage;
  const [est, persisted] = await Promise.all([s?.estimate?.().catch(() => undefined), s?.persisted?.().catch(() => undefined)]);
  return {
    used: est?.usage,
    quota: est?.quota,
    persisted,
    pictures,
    counts: {
      canvases: await d.count('canvases'),
      journal: await d.count('journal'),
      memories: await d.count('memories'),
      projects: await d.count('projects'),
      applications: await d.count('applications'),
      notes: await d.count('workspace'),
      books: await d.count('books'),
    },
    installed: isInstalled(),
  };
}

export function formatBytes(n?: number): string {
  if (n === undefined) return '—';
  if (n < 1024 * 1024) return `${Math.max(0, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
