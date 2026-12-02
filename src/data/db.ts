import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Stroke } from '../sketch/stroke';

/**
 * All personal data lives only in this browser's IndexedDB. Nothing is
 * bundled with the app or sent anywhere; use the backup export to keep a copy.
 */

export interface SketchPage {
  id: string;
  createdAt: number;
  updatedAt: number;
  strokes: Stroke[];
  /** Small PNG data URL shown on the 3D desk and in the page strip. */
  thumbnail?: string;
}

export interface JournalEntry {
  id: string;
  createdAt: number;
  updatedAt: number;
  title: string;
  body: string;
}

export type BookStatus = 'want' | 'reading' | 'finished';

export interface Book {
  id: string;
  title: string;
  author: string;
  status: BookStatus;
  note: string;
  addedAt: number;
}

interface SanctumDB extends DBSchema {
  kv: { key: string; value: unknown };
  sketches: { key: string; value: SketchPage };
  journal: { key: string; value: JournalEntry };
  books: { key: string; value: Book };
}

export const DB_NAME = 'sanctum';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<SanctumDB>> | null = null;

export function db(): Promise<IDBPDatabase<SanctumDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SanctumDB>(DB_NAME, DB_VERSION, {
      upgrade(d) {
        d.createObjectStore('kv');
        d.createObjectStore('sketches', { keyPath: 'id' });
        d.createObjectStore('journal', { keyPath: 'id' });
        d.createObjectStore('books', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

/** For tests: forget the cached connection. */
export async function resetDbConnection() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('kv', key)) as T | undefined;
}

export async function kvSet(key: string, value: unknown) {
  await (await db()).put('kv', value, key);
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Sketches

export async function listSketches(): Promise<SketchPage[]> {
  const all = await (await db()).getAll('sketches');
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function saveSketch(page: SketchPage) {
  await (await db()).put('sketches', page);
}

export async function deleteSketch(id: string) {
  await (await db()).delete('sketches', id);
}

// Journal

export async function listJournal(): Promise<JournalEntry[]> {
  const all = await (await db()).getAll('journal');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveJournal(entry: JournalEntry) {
  await (await db()).put('journal', entry);
}

export async function deleteJournal(id: string) {
  await (await db()).delete('journal', id);
}

// Books

export async function listBooks(): Promise<Book[]> {
  const all = await (await db()).getAll('books');
  return all.sort((a, b) => a.addedAt - b.addedAt);
}

export async function saveBook(book: Book) {
  await (await db()).put('books', book);
}

export async function deleteBook(id: string) {
  await (await db()).delete('books', id);
}
