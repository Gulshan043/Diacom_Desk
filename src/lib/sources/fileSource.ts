/**
 * Where the bytes of a loaded DICOM file come from.
 *
 * The store only ever holds metadata and a `fileId`. When an image is about to
 * be displayed, the file is requested from the source that owns that id. That
 * keeps the rest of the app independent of how files are held: in memory for
 * this session (file inputs, drops), through File System Access API handles,
 * or as an app-managed copy in the origin private file system. Nothing here
 * depends on Cornerstone.
 */

/** What kind of storage a source reads from. */
export type SourceKind = 'session' | 'fs-access' | 'opfs';

/**
 * Whether the source can deliver its files right now:
 * - granted: yes
 * - prompt: the browser needs the user's permission again (Reconnect)
 * - unavailable: the files are gone (session ended, folder moved or deleted)
 */
export type SourceAccess = 'granted' | 'prompt' | 'unavailable';

/** What is known about a file without reading its contents. */
export interface FileMetadata {
  name: string;
  size: number;
  lastModified: number;
  /** Path relative to the chosen folder or archive, when known. */
  relativePath: string | null;
}

export interface FileSource {
  readonly id: string;
  readonly kind: SourceKind;
  /** Shown to the user, e.g. the folder or archive name. */
  readonly name: string;
  /** Prepares the source for reading (e.g. re-opens stored handles). */
  open(): Promise<void>;
  /** The file behind `fileId`. Rejects with FileUnavailableError if it cannot be read. */
  getFile(fileId: string): Promise<File>;
  getFileMetadata(fileId: string): Promise<FileMetadata>;
  /** Checks, without prompting, whether files can be read. */
  verifyAccess(): Promise<SourceAccess>;
  /** Asks the user for access again where the browser allows it (call from a click). */
  reconnect(): Promise<SourceAccess>;
  /** Stops serving the given files. */
  forget(fileIds: readonly string[]): void;
  /** Number of files the source still serves. */
  readonly size: number;
  /** Releases everything the source holds. */
  dispose(): void;
}

/**
 * Logs a failure to load images, unless it is a FileUnavailableError: that is an
 * expected state (permission to read the files must be given again after a
 * reload, or the files were closed) which the viewer already shows with a
 * Reconnect or reload prompt, so it is not an error worth a console.error.
 */
export function logLoadError(message: string, error: unknown): void {
  if (error instanceof FileUnavailableError) return;
  console.error(message, error);
}

/** Thrown when a file cannot be read from its source. */
export class FileUnavailableError extends Error {
  readonly fileId: string;
  readonly access: SourceAccess;

  constructor(fileId: string, access: SourceAccess, message: string) {
    super(message);
    this.name = 'FileUnavailableError';
    this.fileId = fileId;
    this.access = access;
  }
}

/** File ids are `<sourceId>:<n>`, so any id leads back to the source that owns it. */
export function makeFileId(sourceId: string, index: number): string {
  return `${sourceId}:${index}`;
}

export function sourceIdOf(fileId: string): string | null {
  const colon = fileId.lastIndexOf(':');
  return colon > 0 ? fileId.slice(0, colon) : null;
}
