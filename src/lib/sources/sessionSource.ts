import { FileUnavailableError, makeFileId, type FileMetadata, type FileSource } from './fileSource';

/**
 * Files chosen with a file input or dropped on the page, held for this
 * session only. A File is a handle to data on disk, so holding it does not
 * load the file into memory. The browser gives no way to reopen these files
 * after a reload; other sources cover that.
 */
export class TemporarySessionSource implements FileSource {
  readonly kind = 'session' as const;
  readonly id: string;
  readonly name: string;
  private readonly files = new Map<string, { file: File; relativePath: string | null }>();
  private next = 0;
  private disposed = false;

  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }

  /** Starts serving a file and returns its id. */
  add(file: File, relativePath: string | null = null): string {
    if (this.disposed) throw new Error(`Source ${this.id} has been disposed.`);
    const fileId = makeFileId(this.id, this.next++);
    this.files.set(fileId, { file, relativePath });
    return fileId;
  }

  async open(): Promise<void> {}

  async getFile(fileId: string): Promise<File> {
    const entry = this.files.get(fileId);
    if (!entry) {
      throw new FileUnavailableError(
        fileId,
        'unavailable',
        'This file is no longer available in this session. Please load it again.',
      );
    }
    return entry.file;
  }

  async getFileMetadata(fileId: string): Promise<FileMetadata> {
    const entry = this.files.get(fileId);
    if (!entry) throw new FileUnavailableError(fileId, 'unavailable', 'This file is not part of this source.');
    const { file, relativePath } = entry;
    return { name: file.name, size: file.size, lastModified: file.lastModified, relativePath };
  }

  async verifyAccess() {
    return this.disposed ? ('unavailable' as const) : ('granted' as const);
  }

  /** Session files cannot be reopened; choosing them again is a new import. */
  async reconnect() {
    return this.verifyAccess();
  }

  forget(fileIds: readonly string[]): void {
    for (const fileId of fileIds) this.files.delete(fileId);
  }

  get size(): number {
    return this.files.size;
  }

  dispose(): void {
    this.disposed = true;
    this.files.clear();
  }
}
