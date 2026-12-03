import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import type { CanvasDoc } from '../canvas/model';
import { journalV1ToV2, sketchToCanvas } from './migrations';
import type { Application, Asset, Book, JournalEntry, JournalEntryV1, MemoryItem, Project, SketchPage, WorkspaceItem } from './types';
import { track } from './saveState';

export type { Book, BookStatus, JournalEntry, SketchPage } from './types';

/**
 * All personal data lives only in this browser's IndexedDB. Nothing is
 * bundled with the app or sent anywhere; use the backup export to keep a copy.
 *
 * Schema history
 *   v1  kv, sketches, journal (title + body), books
 *   v2  + canvases, assets, memories, projects, applications, workspace;
 *       journal entries become multi-page (typed text + ink per page);
 *       sketchbook pages are copied into canvases (the old store is kept
 *       untouched as an archive)
 */
export interface SanctumDB extends DBSchema {
  kv: { key: string; value: unknown };
  sketches: { key: string; value: SketchPage };
  journal: { key: string; value: JournalEntry; indexes: { createdAt: number } };
  books: { key: string; value: Book };
  canvases: { key: string; value: CanvasDoc; indexes: { updatedAt: number } };
  assets: { key: string; value: Asset };
  memories: { key: string; value: MemoryItem };
  projects: { key: string; value: Project };
  applications: { key: string; value: Application };
  workspace: { key: string; value: WorkspaceItem };
}

export type Store = StoreNames<SanctumDB>;
export type Collection = Exclude<Store, 'kv' | 'sketches'>;

export const DB_NAME = 'sanctum';
export const DB_VERSION = 2;

async function migrateToV2(tx: IDBPTransaction<SanctumDB, Store[], 'versionchange'>) {
  // Journal entries: one text body → pages.
  const journal = tx.objectStore('journal');
  for (let cursor = await journal.openCursor(); cursor; cursor = await cursor.continue()) {
    const value = cursor.value as unknown as JournalEntryV1 & { v?: number };
    if (value.v !== 2) await cursor.update(journalV1ToV2(value));
  }
  journal.createIndex('createdAt', 'createdAt');
  // Sketchbook pages → canvases (copied; the originals stay as an archive).
  const sketches = await tx.objectStore('sketches').getAll();
  sketches.sort((a, b) => a.createdAt - b.createdAt);
  const canvases = tx.objectStore('canvases');
  for (let i = 0; i < sketches.length; i++) {
    if (sketches[i].strokes?.length) await canvases.put(sketchToCanvas(sketches[i], i));
  }
}

let dbPromise: Promise<IDBPDatabase<SanctumDB>> | null = null;

export function db(): Promise<IDBPDatabase<SanctumDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SanctumDB>(DB_NAME, DB_VERSION, {
      async upgrade(d, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          d.createObjectStore('kv');
          d.createObjectStore('sketches', { keyPath: 'id' });
          d.createObjectStore('journal', { keyPath: 'id' });
          d.createObjectStore('books', { keyPath: 'id' });
        }
        if (oldVersion < 2) {
          d.createObjectStore('canvases', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
          d.createObjectStore('assets', { keyPath: 'id' });
          d.createObjectStore('memories', { keyPath: 'id' });
          d.createObjectStore('projects', { keyPath: 'id' });
          d.createObjectStore('applications', { keyPath: 'id' });
          d.createObjectStore('workspace', { keyPath: 'id' });
          await migrateToV2(tx);
        }
      },
      blocked() {
        // Another tab holds the old version open; it will be asked to close.
      },
      blocking() {
        // A newer Sanctum (after an update) needs the database: step aside.
        void dbPromise?.then((d) => d.close());
        dbPromise = null;
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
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
  await track((async () => (await db()).put('kv', value, key))());
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Generic collections ------------------------------------------------------------

type ValueOf<S extends Collection> = SanctumDB[S]['value'];

export async function listAll<S extends Collection>(store: S): Promise<ValueOf<S>[]> {
  return (await (await db()).getAll(store)) as ValueOf<S>[];
}

export async function getOne<S extends Collection>(store: S, id: string): Promise<ValueOf<S> | undefined> {
  return (await (await db()).get(store, id)) as ValueOf<S> | undefined;
}

/** Write one record; the save indicator follows it. */
export function putOne<S extends Collection>(store: S, value: ValueOf<S>): Promise<void> {
  return track(
    (async () => {
      await (await db()).put(store, value as never);
    })(),
  );
}

/** Write several records in one transaction: all or nothing. */
export function putMany<S extends Collection>(store: S, values: ValueOf<S>[]): Promise<void> {
  return track(
    (async () => {
      const tx = (await db()).transaction(store, 'readwrite');
      await Promise.all([...values.map((v) => tx.store.put(v as never)), tx.done]);
    })(),
  );
}

export function deleteOne<S extends Collection>(store: S, id: string): Promise<void> {
  return track(
    (async () => {
      await (await db()).delete(store, id);
    })(),
  );
}

/** Delete a record and the assets it owns, atomically. */
export function deleteWithAssets<S extends Collection>(store: S, id: string, assets: string[]): Promise<void> {
  return track(
    (async () => {
      const tx = (await db()).transaction([store, 'assets'], 'readwrite');
      await Promise.all([
        tx.objectStore(store).delete(id),
        ...assets.map((a) => tx.objectStore('assets').delete(a)),
        tx.done,
      ]);
    })(),
  );
}

// Legacy helpers still used by the house ----------------------------------------------

export async function listSketches(): Promise<SketchPage[]> {
  const all = await (await db()).getAll('sketches');
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function listJournal(): Promise<JournalEntry[]> {
  const all = await listAll('journal');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export const saveJournal = (entry: JournalEntry) => putOne('journal', entry);
export const deleteJournal = (id: string) => deleteOne('journal', id);

export async function listBooks(): Promise<Book[]> {
  const all = await listAll('books');
  return all.sort((a, b) => a.addedAt - b.addedAt);
}

export const saveBook = (book: Book) => putOne('books', book);
export const deleteBook = (id: string) => deleteOne('books', id);

export async function saveSketch(page: SketchPage) {
  await track((async () => (await db()).put('sketches', page))());
}

export async function deleteSketch(id: string) {
  await track((async () => (await db()).delete('sketches', id))());
}
