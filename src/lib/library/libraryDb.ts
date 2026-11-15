import type { DicomInstance } from '@/types/dicom';
import type { FileOrigin } from '@/types/intake';

/**
 * The local library: what a signed-in user imported, kept in IndexedDB in
 * this browser profile (one database per user) so the study list survives a
 * reload. It holds metadata and the way
 * back to each file (a File System Access handle plus a path, or nothing for
 * files the browser cannot reopen), never DICOM pixel data.
 *
 * Stores:
 * - sources   (key id): one per import: kind, name, the picked file and folder handles, import time.
 * - instances (key SOP Instance UID): the instance as the app holds it, plus
 *   its source, its origin under that source's handles, and the study and
 *   series UIDs (indexed). Studies and series are rebuilt from these on load.
 */

/** Before accounts there was one library per browser; now each user has `medlens-library-<user id>`. */
const LEGACY_DB_NAME = 'medlens-library';
const DB_VERSION = 1;

/** The signed-in user whose library is open; null when nobody is signed in. */
let owner: string | null = null;

function dbName(): string {
  if (!owner) throw new DOMException('Nobody is signed in, so there is no study library.', 'InvalidStateError');
  return `${LEGACY_DB_NAME}-${owner}`;
}

/**
 * Switches the library to another user's (or to none). Closes the current
 * connection; the next call opens the new owner's database.
 */
export function setLibraryOwner(userId: string | null): void {
  if (userId === owner) return;
  const previous = connection;
  connection = null;
  owner = userId;
  void previous?.then((db) => db.close()).catch(() => undefined);
}

export function libraryOwner(): string | null {
  return owner;
}

export interface SourceRecord {
  id: string;
  kind: 'fs-access' | 'session';
  name: string;
  /** The picked files and folders (structured-cloned handles); empty for session imports. */
  handles: FileSystemHandle[];
  importedAt: number;
}

export interface InstanceRecord extends DicomInstance {
  sourceId: string;
  studyInstanceUID: string;
  seriesInstanceUID: string;
  /** Where the file is under its source's handles; null when it cannot be reopened. */
  origin: FileOrigin | null;
  savedAt: number;
}

export interface LibraryContents {
  sources: SourceRecord[];
  instances: InstanceRecord[];
}

let connection: Promise<IDBDatabase> | null = null;

export function isLibrarySupported(): boolean {
  return typeof indexedDB !== 'undefined';
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function completion(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException('The library transaction was aborted.', 'AbortError'));
    tx.onerror = () => reject(tx.error);
  });
}

function openDatabase(name: string): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('sources', { keyPath: 'id' });
      const instances = db.createObjectStore('instances', { keyPath: 'id' });
      instances.createIndex('bySource', 'sourceId');
      instances.createIndex('byStudy', 'studyInstanceUID');
      instances.createIndex('bySeries', 'seriesInstanceUID');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new DOMException('The library is open in an older tab.', 'InvalidStateError'));
  });
}

function open(): Promise<IDBDatabase> {
  if (connection) return connection;
  const current = openDatabase(dbName()).then((db) => {
    // Another tab upgrading the schema: step aside rather than block it.
    db.onversionchange = () => {
      db.close();
      if (connection === current) connection = null;
    };
    return db;
  });
  connection = current.catch((error: unknown) => {
    if (connection === current) connection = null;
    throw error;
  });
  return connection;
}

/**
 * Moves the study list saved before accounts existed (one per browser) into
 * the signed-in user's library, then deletes it, so it is neither lost nor
 * left behind unowned. The first user to sign in on this browser gets it.
 */
export async function adoptLegacyLibrary(): Promise<boolean> {
  if (!owner || typeof indexedDB.databases !== 'function') return false;
  const existing = await indexedDB.databases();
  if (!existing.some((info) => info.name === LEGACY_DB_NAME)) return false;

  const legacy = await openDatabase(LEGACY_DB_NAME);
  let contents: LibraryContents;
  try {
    const tx = legacy.transaction(['sources', 'instances'], 'readonly');
    const done = completion(tx);
    const [sources, instances] = await Promise.all([
      request(tx.objectStore('sources').getAll() as IDBRequest<SourceRecord[]>),
      request(tx.objectStore('instances').getAll() as IDBRequest<InstanceRecord[]>),
    ]);
    await done;
    contents = { sources, instances };
  } finally {
    legacy.close();
  }
  for (const source of contents.sources) {
    await saveImport(
      source,
      contents.instances.filter((instance) => instance.sourceId === source.id),
    );
  }
  // Not awaited: an old tab still holding it open would delay the delete, not the restore.
  indexedDB.deleteDatabase(LEGACY_DB_NAME);
  return contents.instances.length > 0;
}

/** Closes the connection (tests, and before deleting the database). */
export async function closeLibrary(): Promise<void> {
  const db = await connection?.catch(() => null);
  db?.close();
  connection = null;
}

/** Deletes sources left without instances; runs inside the caller's transaction. */
async function pruneSources(tx: IDBTransaction, sourceIds: Iterable<string>): Promise<void> {
  const bySource = tx.objectStore('instances').index('bySource');
  const sources = tx.objectStore('sources');
  for (const sourceId of new Set(sourceIds)) {
    if ((await request(bySource.count(sourceId))) === 0) await request(sources.delete(sourceId));
  }
}

/**
 * Saves one import: its source and its accepted instances. An instance that
 * was already in the library (imported again to relink it) is replaced, and
 * a source left with no instances is removed.
 */
export async function saveImport(source: SourceRecord, instances: readonly InstanceRecord[]): Promise<void> {
  const db = await open();
  const tx = db.transaction(['sources', 'instances'], 'readwrite');
  const done = completion(tx);
  const store = tx.objectStore('instances');
  const previousSources: string[] = [];
  try {
    await request(tx.objectStore('sources').put(source));
    for (const instance of instances) {
      const previous = (await request(store.get(instance.id))) as InstanceRecord | undefined;
      if (previous && previous.sourceId !== instance.sourceId) previousSources.push(previous.sourceId);
      await request(store.put(instance));
    }
    await pruneSources(tx, previousSources);
  } catch (error) {
    tx.abort();
    await done.catch(() => undefined);
    throw error;
  }
  await done;
}

/** Updates a source's stored handles (after Relink). */
export async function saveSource(source: SourceRecord): Promise<void> {
  const db = await open();
  const tx = db.transaction('sources', 'readwrite');
  const done = completion(tx);
  tx.objectStore('sources').put(source);
  await done;
}

export async function loadLibrary(): Promise<LibraryContents> {
  const db = await open();
  const tx = db.transaction(['sources', 'instances'], 'readonly');
  const done = completion(tx);
  const [sources, instances] = await Promise.all([
    request(tx.objectStore('sources').getAll() as IDBRequest<SourceRecord[]>),
    request(tx.objectStore('instances').getAll() as IDBRequest<InstanceRecord[]>),
  ]);
  await done;
  return { sources, instances };
}

/** Removes instances (Remove study) and any source they leave empty. */
export async function deleteInstances(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await open();
  const tx = db.transaction(['sources', 'instances'], 'readwrite');
  const done = completion(tx);
  const store = tx.objectStore('instances');
  const touched: string[] = [];
  try {
    for (const id of ids) {
      const previous = (await request(store.get(id))) as InstanceRecord | undefined;
      if (!previous) continue;
      touched.push(previous.sourceId);
      await request(store.delete(id));
    }
    await pruneSources(tx, touched);
  } catch (error) {
    tx.abort();
    await done.catch(() => undefined);
    throw error;
  }
  await done;
}

/** Empties the library (Close all, or turning "Remember studies" off). */
export async function clearLibrary(): Promise<void> {
  const db = await open();
  const tx = db.transaction(['sources', 'instances'], 'readwrite');
  const done = completion(tx);
  tx.objectStore('sources').clear();
  tx.objectStore('instances').clear();
  await done;
}
