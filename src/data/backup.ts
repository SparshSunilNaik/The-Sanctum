import { db, type Book, type JournalEntry, type SketchPage } from './db';

export const BACKUP_APP = 'sanctum';
export const BACKUP_VERSION = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  kv: Record<string, unknown>;
  sketches: SketchPage[];
  journal: JournalEntry[];
  books: Book[];
}

export async function createBackup(): Promise<Backup> {
  const d = await db();
  const kv: Record<string, unknown> = {};
  const keys = await d.getAllKeys('kv');
  for (const k of keys) kv[String(k)] = await d.get('kv', k);
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    kv,
    sketches: await d.getAll('sketches'),
    journal: await d.getAll('journal'),
    books: await d.getAll('books'),
  };
}

export class BackupError extends Error {}

function arrayOf<T>(x: unknown, check: (i: T) => boolean): T[] {
  if (x === undefined) return [];
  if (!Array.isArray(x) || !x.every((i) => i && typeof i === 'object' && check(i as T)))
    throw new BackupError('The backup file is damaged.');
  return x as T[];
}

/** Validate an unknown parsed JSON value as a backup. Throws BackupError when invalid. */
export function parseBackup(value: unknown): Backup {
  if (!value || typeof value !== 'object') throw new BackupError('This file is not a Sanctum backup.');
  const v = value as Partial<Backup>;
  if (v.app !== BACKUP_APP) throw new BackupError('This file is not a Sanctum backup.');
  if (typeof v.version !== 'number' || v.version > BACKUP_VERSION)
    throw new BackupError('This backup was made by a newer version of Sanctum.');
  return {
    app: BACKUP_APP,
    version: v.version,
    exportedAt: String(v.exportedAt ?? ''),
    kv: v.kv && typeof v.kv === 'object' ? (v.kv as Record<string, unknown>) : {},
    sketches: arrayOf<SketchPage>(v.sketches, (s) => typeof s.id === 'string' && Array.isArray(s.strokes)),
    journal: arrayOf<JournalEntry>(v.journal, (e) => typeof e.id === 'string' && typeof e.body === 'string'),
    books: arrayOf<Book>(v.books, (b) => typeof b.id === 'string' && typeof b.title === 'string'),
  };
}

/** Replace all local data with the backup's contents. */
export async function restoreBackup(b: Backup) {
  const d = await db();
  const tx = d.transaction(['kv', 'sketches', 'journal', 'books'], 'readwrite');
  const kv = tx.objectStore('kv');
  const sketches = tx.objectStore('sketches');
  const journal = tx.objectStore('journal');
  const books = tx.objectStore('books');
  await Promise.all([kv.clear(), sketches.clear(), journal.clear(), books.clear()]);
  await Promise.all([
    ...Object.entries(b.kv).map(([k, val]) => kv.put(val, k)),
    ...b.sketches.map((s) => sketches.put(s)),
    ...b.journal.map((e) => journal.put(e)),
    ...b.books.map((bk) => books.put(bk)),
  ]);
  await tx.done;
}

export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `sanctum-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

/** Trigger a download of the backup in the browser. */
export async function downloadBackup(): Promise<Backup> {
  const backup = await createBackup();
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return backup;
}
