/**
 * In-memory stand-ins for File System Access handles, for unit tests in Node:
 * just the members the app uses (kind, name, getFile, getFileHandle,
 * getDirectoryHandle, entries, queryPermission, requestPermission).
 */

type Permission = 'granted' | 'prompt' | 'denied';

/** Shared permission state, as the browser keeps one per picked handle. */
export class PermissionState {
  value: Permission = 'granted';
}

const notFound = (name: string) => new DOMException(`${name} was not found`, 'NotFoundError');

export class FakeFileHandle {
  readonly kind = 'file' as const;
  constructor(
    readonly name: string,
    public contents: Uint8Array | string,
    public lastModified = 1_700_000_000_000,
    readonly permission = new PermissionState(),
  ) {}

  async getFile(): Promise<File> {
    return new File([this.contents as BlobPart], this.name, { lastModified: this.lastModified });
  }

  async queryPermission(): Promise<Permission> {
    return this.permission.value;
  }

  async requestPermission(): Promise<Permission> {
    this.permission.value = 'granted';
    return 'granted';
  }
}

export class FakeDirectoryHandle {
  readonly kind = 'directory' as const;
  readonly children = new Map<string, FakeFileHandle | FakeDirectoryHandle>();

  constructor(
    readonly name: string,
    readonly permission = new PermissionState(),
  ) {}

  /** Adds a file at a slash-separated path below this folder, creating folders on the way. */
  addFile(path: string, contents: Uint8Array | string, lastModified?: number): FakeFileHandle {
    const [first = '', ...rest] = path.split('/');
    if (rest.length === 0) {
      const file = new FakeFileHandle(first, contents, lastModified, this.permission);
      this.children.set(first, file);
      return file;
    }
    let folder = this.children.get(first);
    if (!(folder instanceof FakeDirectoryHandle)) {
      folder = new FakeDirectoryHandle(first, this.permission);
      this.children.set(first, folder);
    }
    return folder.addFile(rest.join('/'), contents, lastModified);
  }

  async getDirectoryHandle(name: string): Promise<FakeDirectoryHandle> {
    const child = this.children.get(name);
    if (!(child instanceof FakeDirectoryHandle)) throw notFound(name);
    return child;
  }

  async getFileHandle(name: string): Promise<FakeFileHandle> {
    const child = this.children.get(name);
    if (!(child instanceof FakeFileHandle)) throw notFound(name);
    return child;
  }

  async *entries(): AsyncGenerator<[string, FakeFileHandle | FakeDirectoryHandle]> {
    yield* this.children.entries();
  }

  async queryPermission(): Promise<Permission> {
    return this.permission.value;
  }

  async requestPermission(): Promise<Permission> {
    this.permission.value = 'granted';
    return 'granted';
  }
}

/** The fakes typed as the DOM handles the app expects. */
export const asHandle = (handle: FakeFileHandle | FakeDirectoryHandle) => handle as unknown as FileSystemHandle;
