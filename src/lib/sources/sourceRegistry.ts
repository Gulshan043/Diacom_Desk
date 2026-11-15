import { FileUnavailableError, sourceIdOf, type FileMetadata, type FileSource } from './fileSource';
import { FileSystemAccessSource, RestoredSessionSource } from './fileSystemAccessSource';
import { TemporarySessionSource } from './sessionSource';

/**
 * Every file source of the session, and the way from a `fileId` to its file.
 * Module state, like the Cornerstone caches: sources hold handles and File
 * objects, which do not belong in React or Zustand state.
 */
const sources = new Map<string, FileSource>();

/**
 * A source id that stays unique across reloads, since sources restored from
 * the library keep theirs (a counter would restart and collide).
 */
function newSourceId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replaceAll('-', '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}-${random}`;
}

function ownerOf(fileId: string): FileSource {
  const sourceId = sourceIdOf(fileId);
  const source = sourceId ? sources.get(sourceId) : undefined;
  if (!source) {
    throw new FileUnavailableError(fileId, 'unavailable', 'The files for this image are no longer available.');
  }
  return source;
}

export const fileSources = {
  /** A new in-memory source for one import (file inputs and drops). */
  createSessionSource(name: string): TemporarySessionSource {
    const source = new TemporarySessionSource(newSourceId('session'), name);
    sources.set(source.id, source);
    return source;
  },

  /** A new source reading through picked or dropped File System Access handles. */
  createFileSystemSource(name: string, roots: readonly FileSystemHandle[]): FileSystemAccessSource {
    const source = new FileSystemAccessSource(newSourceId('fs'), name, roots);
    sources.set(source.id, source);
    return source;
  },

  /** Adds a source restored from the library under its stored id. */
  register(source: FileSource): void {
    sources.get(source.id)?.dispose();
    sources.set(source.id, source);
  },

  /**
   * True when the file's source can never deliver it again in this session
   * (a session import restored after a reload). Importing the same image
   * again then relinks it instead of counting as a duplicate.
   */
  isRestoredSessionFile(fileId: string): boolean {
    const sourceId = sourceIdOf(fileId);
    return sourceId !== null && sources.get(sourceId) instanceof RestoredSessionSource;
  },

  get(sourceId: string): FileSource | undefined {
    return sources.get(sourceId);
  },

  all(): FileSource[] {
    return [...sources.values()];
  },

  /** The file behind `fileId`, from whichever source owns it. */
  async getFile(fileId: string): Promise<File> {
    return ownerOf(fileId).getFile(fileId);
  },

  async getFileMetadata(fileId: string): Promise<FileMetadata> {
    return ownerOf(fileId).getFileMetadata(fileId);
  },

  /**
   * Stops serving the given files. A source left with no files is disposed,
   * so an import whose studies were all removed leaves nothing behind.
   */
  forget(fileIds: readonly string[]): void {
    const bySource = new Map<string, string[]>();
    for (const fileId of fileIds) {
      const sourceId = sourceIdOf(fileId);
      if (sourceId) bySource.set(sourceId, [...(bySource.get(sourceId) ?? []), fileId]);
    }
    for (const [sourceId, ids] of bySource) {
      const source = sources.get(sourceId);
      if (!source) continue;
      source.forget(ids);
      if (source.size === 0) this.dispose(sourceId);
    }
  },

  dispose(sourceId: string): void {
    sources.get(sourceId)?.dispose();
    sources.delete(sourceId);
  },

  /** Disposes every source (Close all). */
  clear(): void {
    for (const source of sources.values()) source.dispose();
    sources.clear();
  },

  get size(): number {
    return sources.size;
  },
};
