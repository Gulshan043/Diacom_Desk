import { parseDicomFile } from '@/lib/dicom/parseDicomFile';
import { extractZipEntry } from '@/lib/intake/zip';
import type { FileOrigin } from '@/types/intake';
import { FileUnavailableError, makeFileId, sourceIdOf, type FileMetadata, type FileSource, type SourceAccess } from './fileSource';
import { queryReadPermission, requestReadPermission } from './fsAccess';

/**
 * Files the user picked or dropped in a browser with the File System Access
 * API, read through the handles of the picked files and folders. The handles
 * are stored (in IndexedDB, by the library), so after a reload the original
 * files are read again in place: nothing is copied. A ZIP archive is one
 * picked file; its entries are extracted one at a time when displayed.
 *
 * Before each read the browser's permission is checked. After a reload it is
 * usually "prompt": the user has to allow access again (Reconnect), which the
 * browser only accepts during a click.
 */
export class FileSystemAccessSource implements FileSource {
  readonly kind = 'fs-access' as const;
  readonly id: string;
  readonly name: string;
  private roots: FileSystemHandle[];
  /** Per file: where it is, its name, and the SOP Instance UID it held when imported. */
  private readonly origins = new Map<string, FileOrigin & { name: string; uid?: string }>();
  /** Folder handles already resolved, keyed by root and path. */
  private readonly folders = new Map<string, Promise<FileSystemDirectoryHandle>>();
  private next = 0;
  private disposed = false;

  constructor(id: string, name: string, roots: readonly FileSystemHandle[]) {
    this.id = id;
    this.name = name;
    this.roots = [...roots];
  }

  /** The picked files and folders, for storing. */
  get handles(): readonly FileSystemHandle[] {
    return this.roots;
  }

  /** Starts serving a file found at `origin` and returns its id. */
  add(origin: FileOrigin, name: string, sopInstanceUID?: string): string {
    const fileId = makeFileId(this.id, this.next++);
    this.origins.set(fileId, { ...origin, name, uid: sopInstanceUID });
    return fileId;
  }

  /** Serves a file restored from the library under its stored id. */
  restore(fileId: string, origin: FileOrigin, name: string, sopInstanceUID?: string): void {
    this.origins.set(fileId, { ...origin, name, uid: sopInstanceUID });
    const n = Number(fileId.slice(fileId.lastIndexOf(':') + 1));
    if (sourceIdOf(fileId) === this.id && Number.isFinite(n)) this.next = Math.max(this.next, n + 1);
  }

  originOf(fileId: string): FileOrigin | undefined {
    const origin = this.origins.get(fileId);
    if (!origin) return undefined;
    const { root, path, size, lastModified, entry } = origin;
    return entry ? { root, path, size, lastModified, entry } : { root, path, size, lastModified };
  }

  async open(): Promise<void> {}

  private unavailable(fileId: string, access: SourceAccess, message: string): FileUnavailableError {
    return new FileUnavailableError(fileId, access, message);
  }

  private folder(root: number, path: readonly string[]): Promise<FileSystemDirectoryHandle> {
    const key = `${root}/${path.join('/')}`;
    let pending = this.folders.get(key);
    if (!pending) {
      pending = (async () => {
        let handle = this.roots[root] as FileSystemDirectoryHandle;
        for (const name of path) handle = await handle.getDirectoryHandle(name);
        return handle;
      })();
      // A failed lookup (folder moved) must not be remembered.
      pending.catch(() => this.folders.delete(key));
      this.folders.set(key, pending);
    }
    return pending;
  }

  async getFile(fileId: string): Promise<File> {
    const origin = this.origins.get(fileId);
    const root = origin ? this.roots[origin.root] : undefined;
    if (this.disposed || !origin || !root) {
      throw this.unavailable(fileId, 'unavailable', 'This file is no longer part of the library.');
    }

    if ((await queryReadPermission(root)) !== 'granted') {
      throw this.unavailable(
        fileId,
        'prompt',
        `The browser needs your permission again to read “${this.name}”. Choose Reconnect to allow it.`,
      );
    }

    let file: File;
    try {
      const handle =
        root.kind === 'file'
          ? (root as FileSystemFileHandle)
          : await (await this.folder(origin.root, origin.path.slice(0, -1))).getFileHandle(origin.path.at(-1) ?? '');
      file = await handle.getFile();
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        throw this.unavailable(fileId, 'prompt', `Access to “${this.name}” was not allowed. Choose Reconnect to allow it.`);
      }
      throw this.unavailable(
        fileId,
        'unavailable',
        `“${this.name}” could not be found. It may have been moved, renamed or deleted. Choose Relink to locate it.`,
      );
    }

    const changed = () =>
      this.unavailable(
        fileId,
        'unavailable',
        `A file in “${this.name}” has changed since it was imported. Choose Relink, or import it again.`,
      );
    if (file.size !== origin.size) throw changed();
    const result = origin.entry
      ? new File([await extractZipEntry(file, origin.entry)], origin.name, { lastModified: file.lastModified })
      : file;
    if (file.lastModified !== origin.lastModified) {
      // A copied or moved folder can carry new dates: still the same image if
      // its header holds the same SOP Instance UID (a 128 KiB read).
      if (!origin.uid || !(await holdsInstance(result, origin.uid))) throw changed();
      origin.lastModified = file.lastModified;
    }
    return result;
  }

  async getFileMetadata(fileId: string): Promise<FileMetadata> {
    const origin = this.origins.get(fileId);
    if (!origin) throw this.unavailable(fileId, 'unavailable', 'This file is not part of this source.');
    const rootName = this.roots[origin.root]?.name ?? '';
    const parts = origin.entry ? [rootName, ...origin.path, ...origin.entry.path.split('/')] : [rootName, ...origin.path];
    return {
      name: origin.name,
      size: origin.entry?.uncompressedSize ?? origin.size,
      lastModified: origin.lastModified,
      relativePath: parts.length > 1 ? parts.join('/') : null,
    };
  }

  async verifyAccess(): Promise<SourceAccess> {
    if (this.disposed) return 'unavailable';
    for (const root of this.roots) {
      if ((await queryReadPermission(root)) !== 'granted') return 'prompt';
    }
    return 'granted';
  }

  /** Asks for read access to every picked file and folder. Call from a click. */
  async reconnect(): Promise<SourceAccess> {
    if (this.disposed) return 'unavailable';
    for (const root of this.roots) {
      if ((await requestReadPermission(root)) !== 'granted') return 'prompt';
    }
    this.folders.clear();
    return 'granted';
  }

  /**
   * Points the source at new handles for its picked files or folders (after
   * they were moved or renamed): `replacements` maps a root index to its new
   * handle, which must be of the same kind.
   */
  relink(replacements: ReadonlyMap<number, FileSystemHandle>): void {
    for (const [index, handle] of replacements) {
      const current = this.roots[index];
      if (current && current.kind === handle.kind) this.roots[index] = handle;
    }
    this.folders.clear();
  }

  forget(fileIds: readonly string[]): void {
    for (const fileId of fileIds) this.origins.delete(fileId);
  }

  get size(): number {
    return this.origins.size;
  }

  dispose(): void {
    this.disposed = true;
    this.origins.clear();
    this.folders.clear();
  }
}

/** True when the file is a DICOM image with the given SOP Instance UID. */
async function holdsInstance(file: Blob, sopInstanceUID: string): Promise<boolean> {
  try {
    const assessment = await parseDicomFile(file);
    return assessment.ok && assessment.metadata.sopInstanceUID === sopInstanceUID;
  } catch {
    return false;
  }
}

/**
 * A session import restored from the library after a reload. Its files came
 * from a file input or a plain drop, which the browser cannot reopen, so
 * every read reports them unavailable until they are chosen again.
 */
export class RestoredSessionSource implements FileSource {
  readonly kind = 'session' as const;
  readonly restored = true;
  readonly id: string;
  readonly name: string;
  private readonly fileIds = new Set<string>();

  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }

  restore(fileId: string): void {
    this.fileIds.add(fileId);
  }

  async open(): Promise<void> {}

  async getFile(fileId: string): Promise<File> {
    throw new FileUnavailableError(
      fileId,
      'unavailable',
      `“${this.name}” was opened without folder access, so the browser cannot reopen it after a reload. Choose the same files again to relink them.`,
    );
  }

  async getFileMetadata(fileId: string): Promise<FileMetadata> {
    throw new FileUnavailableError(fileId, 'unavailable', 'The file is not available in this session.');
  }

  async verifyAccess(): Promise<SourceAccess> {
    return 'unavailable';
  }

  async reconnect(): Promise<SourceAccess> {
    return 'unavailable';
  }

  forget(fileIds: readonly string[]): void {
    for (const fileId of fileIds) this.fileIds.delete(fileId);
  }

  get size(): number {
    return this.fileIds.size;
  }

  dispose(): void {
    this.fileIds.clear();
  }
}
