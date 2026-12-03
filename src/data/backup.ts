import { db, type Collection } from './db';
import {
  normaliseApplication,
  normaliseCanvas,
  normaliseJournal,
  normaliseMemory,
  normaliseProject,
  normaliseWorkspaceItem,
  sketchToCanvas,
} from './migrations';
import type { Application, Asset, Book, JournalEntry, MemoryItem, Project, SketchPage, WorkspaceItem } from './types';
import type { CanvasDoc } from '../canvas/model';

export const BACKUP_APP = 'sanctum';
export const BACKUP_VERSION = 2;

/** Assets travel as base64 so the backup is a single JSON file. */
export interface AssetJson extends Omit<Asset, 'data'> {
  data: string;
}

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  kv: Record<string, unknown>;
  journal: JournalEntry[];
  books: Book[];
  canvases: CanvasDoc[];
  assets: AssetJson[];
  memories: MemoryItem[];
  projects: Project[];
  applications: Application[];
  workspace: WorkspaceItem[];
}

/** Keys in kv that describe this device rather than the owner's things. */
const DEVICE_KEYS = new Set<string>([]);

export function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(s);
}

export function base64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export async function createBackup(): Promise<Backup> {
  const d = await db();
  const kv: Record<string, unknown> = {};
  for (const k of await d.getAllKeys('kv')) if (!DEVICE_KEYS.has(String(k))) kv[String(k)] = await d.get('kv', k);
  const assets = (await d.getAll('assets')).map((a) => ({ ...a, data: bufferToBase64(a.data) }));
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    kv,
    journal: await d.getAll('journal'),
    books: await d.getAll('books'),
    canvases: await d.getAll('canvases'),
    assets,
    memories: await d.getAll('memories'),
    projects: await d.getAll('projects'),
    applications: await d.getAll('applications'),
    workspace: await d.getAll('workspace'),
  };
}

export class BackupError extends Error {}

function list(x: unknown): unknown[] {
  if (x === undefined) return [];
  if (!Array.isArray(x)) throw new BackupError('The backup file is damaged.');
  return x;
}

function strict<T>(x: unknown, normalise: (v: unknown) => T | null): T[] {
  return list(x).map((v) => {
    const out = normalise(v);
    if (!out) throw new BackupError('The backup file is damaged.');
    return out;
  });
}

function book(v: unknown): Book | null {
  const b = v as Partial<Book> | null;
  if (!b || typeof b.id !== 'string' || typeof b.title !== 'string') return null;
  return {
    id: b.id,
    title: b.title,
    author: typeof b.author === 'string' ? b.author : '',
    status: b.status === 'reading' || b.status === 'finished' ? b.status : 'want',
    note: typeof b.note === 'string' ? b.note : '',
    addedAt: typeof b.addedAt === 'number' ? b.addedAt : Date.now(),
  };
}

function asset(v: unknown): AssetJson | null {
  const a = v as Partial<AssetJson> | null;
  if (!a || typeof a.id !== 'string' || typeof a.data !== 'string' || typeof a.mime !== 'string') return null;
  if (!/^image\//.test(a.mime)) return null;
  try {
    atob(a.data.slice(0, 64));
  } catch {
    return null;
  }
  return {
    id: a.id,
    mime: a.mime,
    width: typeof a.width === 'number' ? a.width : 0,
    height: typeof a.height === 'number' ? a.height : 0,
    data: a.data,
    role: a.role === 'display' || a.role === 'thumb' ? a.role : 'original',
    parent: typeof a.parent === 'string' ? a.parent : undefined,
    createdAt: typeof a.createdAt === 'number' ? a.createdAt : Date.now(),
  };
}

/**
 * Validate an unknown parsed JSON value as a backup, upgrading older formats.
 * Throws BackupError, and changes nothing, when it is not a usable backup.
 */
export function parseBackup(value: unknown): Backup {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BackupError('This file is not a Sanctum backup.');
  const v = value as Record<string, unknown>;
  if (v.app !== BACKUP_APP) throw new BackupError('This file is not a Sanctum backup.');
  if (typeof v.version !== 'number' || v.version < 1) throw new BackupError('This file is not a Sanctum backup.');
  if (v.version > BACKUP_VERSION) throw new BackupError('This backup was made by a newer version of Sanctum.');
  if (v.kv !== undefined && (typeof v.kv !== 'object' || v.kv === null || Array.isArray(v.kv)))
    throw new BackupError('The backup file is damaged.');

  // Version 1 kept sketchbook pages; they become canvases.
  const legacySketches = list(v.sketches) as SketchPage[];
  if (!legacySketches.every((s) => s && typeof s.id === 'string' && Array.isArray(s.strokes)))
    throw new BackupError('The backup file is damaged.');
  const canvases = strict(v.canvases, normaliseCanvas);
  const have = new Set(canvases.map((c) => c.id));
  legacySketches
    .filter((s) => !have.has(s.id) && s.strokes.length)
    .forEach((s, i) => canvases.push(sketchToCanvas(s, i)));

  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: String(v.exportedAt ?? ''),
    kv: (v.kv as Record<string, unknown>) ?? {},
    journal: strict(v.journal, normaliseJournal),
    books: strict(v.books, book),
    canvases,
    assets: strict(v.assets, asset),
    memories: strict(v.memories, normaliseMemory),
    projects: strict(v.projects, normaliseProject),
    applications: strict(v.applications, normaliseApplication),
    workspace: strict(v.workspace, normaliseWorkspaceItem),
  };
}

export const RESTORED_STORES: ('kv' | Collection)[] = [
  'kv',
  'journal',
  'books',
  'canvases',
  'assets',
  'memories',
  'projects',
  'applications',
  'workspace',
];

/** Replace all local data with the backup's contents, in one transaction. */
export async function restoreBackup(b: Backup) {
  const d = await db();
  const tx = d.transaction(RESTORED_STORES, 'readwrite');
  await Promise.all(RESTORED_STORES.map((s) => tx.objectStore(s).clear()));
  const put = <S extends Collection>(s: S, values: unknown[]) => values.map((x) => tx.objectStore(s).put(x as never));
  await Promise.all([
    ...Object.entries(b.kv).map(([k, val]) => tx.objectStore('kv').put(val, k)),
    ...put('journal', b.journal),
    ...put('books', b.books),
    ...put('canvases', b.canvases),
    ...put(
      'assets',
      b.assets.map((a) => ({ ...a, data: base64ToBuffer(a.data) })),
    ),
    ...put('memories', b.memories),
    ...put('projects', b.projects),
    ...put('applications', b.applications),
    ...put('workspace', b.workspace),
  ]);
  await tx.done;
}

export function backupFileName(date = new Date(), encrypted = false): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `sanctum-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}${encrypted ? '.locked' : ''}.json`;
}

/** Save a file through the browser's download (iPad: to Files). */
export function downloadFile(name: string, data: BlobPart, type: string) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Trigger a download of the backup in the browser. */
export async function downloadBackup(): Promise<Backup> {
  const backup = await createBackup();
  downloadFile(backupFileName(), JSON.stringify(backup), 'application/json');
  return backup;
}
