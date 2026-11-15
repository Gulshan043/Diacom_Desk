import { filesFromDataTransfer, isSystemFile } from '@/lib/intake/collectFiles';
import type { IntakeFile } from '@/types/intake';

/**
 * The parts of the File System Access API that MedLens uses, behind feature
 * detection. Chromium browsers (Chrome, Edge, Opera) on desktop support the
 * pickers, permission checks on stored handles and handles for dropped items;
 * Firefox and Safari do not, and keep using file inputs. TypeScript's DOM
 * library does not declare these (they are not yet a web standard), so they
 * are typed here, narrowly.
 */

type ReadPermission = 'granted' | 'prompt' | 'denied';

interface PermissionDescriptor {
  mode: 'read' | 'readwrite';
}

interface PermissionedHandle {
  queryPermission?: (descriptor: PermissionDescriptor) => Promise<ReadPermission>;
  requestPermission?: (descriptor: PermissionDescriptor) => Promise<ReadPermission>;
}

interface PickerWindow {
  showDirectoryPicker?: (options?: { id?: string; mode?: 'read' }) => Promise<FileSystemDirectoryHandle>;
  showOpenFilePicker?: (options?: {
    id?: string;
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle[]>;
}

const READ: PermissionDescriptor = { mode: 'read' };

const pickerWindow = (): PickerWindow | null =>
  typeof window === 'undefined' ? null : (window as unknown as PickerWindow);

/** True when the browser can pick files and folders as handles that survive a reload. */
export function supportsFileSystemAccess(): boolean {
  const w = pickerWindow();
  return typeof w?.showDirectoryPicker === 'function' && typeof w.showOpenFilePicker === 'function';
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/** Opens the folder picker. Null when the user cancels. */
export async function pickDirectory(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return (await pickerWindow()?.showDirectoryPicker?.({ id: 'medlens-dicom', mode: 'read' })) ?? null;
  } catch (error) {
    if (isAbort(error)) return null;
    throw error;
  }
}

/** Opens the file picker (any file, or ZIP archives only). Empty when the user cancels. */
export async function pickFileHandles({ zip = false } = {}): Promise<FileSystemFileHandle[]> {
  try {
    return (
      (await pickerWindow()?.showOpenFilePicker?.({
        id: 'medlens-dicom',
        multiple: true,
        ...(zip && {
          types: [{ description: 'ZIP archives', accept: { 'application/zip': ['.zip'] } }],
          excludeAcceptAllOption: true,
        }),
      })) ?? []
    );
  } catch (error) {
    if (isAbort(error)) return [];
    throw error;
  }
}

/** Read permission of a stored handle, without prompting. Handles without the API count as granted. */
export async function queryReadPermission(handle: FileSystemHandle): Promise<ReadPermission> {
  const permissioned = handle as unknown as PermissionedHandle;
  return permissioned.queryPermission ? permissioned.queryPermission(READ) : 'granted';
}

/** Asks the user to allow reading again. Browsers only show the prompt during a click or key press. */
export async function requestReadPermission(handle: FileSystemHandle): Promise<ReadPermission> {
  const permissioned = handle as unknown as PermissionedHandle;
  return permissioned.requestPermission ? permissioned.requestPermission(READ) : 'granted';
}

/**
 * Handles for the files and folders of a drop, where the browser provides
 * them. Must be called synchronously inside the drop handler (the items are
 * cleared once the event ends); resolves with null when any item has no
 * handle, so the caller falls back to plain files.
 */
export function handlesFromDataTransfer(dataTransfer: DataTransfer): Promise<FileSystemHandle[] | null> | null {
  const items = Array.from(dataTransfer.items).filter((item) => item.kind === 'file');
  type HandleItem = DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> };
  if (items.length === 0 || items.some((item) => typeof (item as HandleItem).getAsFileSystemHandle !== 'function')) {
    return null;
  }
  let requests: Promise<FileSystemHandle | null>[];
  try {
    requests = items.map((item) => (item as HandleItem).getAsFileSystemHandle!());
  } catch {
    return null;
  }
  return Promise.all(requests).then(
    (handles) => (handles.every((h): h is FileSystemHandle => h !== null) ? handles : null),
    () => null,
  );
}

const isDirectory = (handle: FileSystemHandle): handle is FileSystemDirectoryHandle => handle.kind === 'directory';

/**
 * Reads the files below picked handles, depth first, each with its origin
 * (which handle, which path) so it can be found again after a reload.
 * Relative paths start with the picked folder's name, like a folder input's.
 * Operating-system files (.DS_Store, Thumbs.db) are left out.
 */
export async function filesFromHandles(roots: readonly FileSystemHandle[], signal?: AbortSignal): Promise<IntakeFile[]> {
  const out: IntakeFile[] = [];

  const visit = async (handle: FileSystemHandle, root: number, path: string[], display: string[]) => {
    if (signal?.aborted) return;
    if (isDirectory(handle)) {
      const children: [string, FileSystemHandle][] = [];
      for await (const entry of handle.entries()) children.push(entry);
      // A stable order, independent of how the file system lists entries.
      children.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
      for (const [name, child] of children) await visit(child, root, [...path, name], [...display, name]);
      return;
    }
    if (isSystemFile(handle.name)) return;
    try {
      const file = await (handle as FileSystemFileHandle).getFile();
      out.push({
        file,
        relativePath: display.length > 1 ? display.join('/') : null,
        origin: { root, path, size: file.size, lastModified: file.lastModified },
      });
    } catch {
      // Unreadable entries (permissions, removed meanwhile) are skipped, as with drops.
    }
  };

  for (const [root, handle] of roots.entries()) {
    await visit(handle, root, [], [handle.name]);
  }
  return out;
}

/** What a drop yields: the files, plus the dropped items' handles when every item has one. */
export interface DroppedFiles {
  files: IntakeFile[];
  roots: FileSystemHandle[] | null;
  name: string | undefined;
}

/**
 * Reads a drop. Must be called synchronously inside the drop handler: both
 * the handles and the plain-file fallback are requested before the event
 * ends. Handles win, so a dropped folder or archive can be reopened later.
 */
export function readDrop(dataTransfer: DataTransfer): Promise<DroppedFiles> {
  const handles = handlesFromDataTransfer(dataTransfer);
  const plain = filesFromDataTransfer(dataTransfer);
  return (async () => {
    const roots = handles ? await handles : null;
    if (roots && roots.length > 0) {
      const files = await filesFromHandles(roots).catch(() => []);
      // Handles that yield nothing readable (e.g. a synthetic drop): use the plain files.
      if (files.length > 0) return { files, roots, name: roots.length === 1 ? roots[0]!.name : `${roots.length} items` };
    }
    return { files: await plain, roots: null, name: undefined };
  })();
}
