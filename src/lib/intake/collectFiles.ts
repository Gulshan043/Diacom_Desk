import type { IntakeFile } from '@/types/intake';

const SYSTEM_FILE_NAMES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini', 'ehthumbs.db']);

/**
 * Operating-system metadata files that appear when whole folders are
 * selected. They are skipped silently rather than reported as invalid DICOM.
 */
export function isSystemFile(fileName: string): boolean {
  const name = fileName.toLowerCase();
  return SYSTEM_FILE_NAMES.has(name) || name.startsWith('._');
}

/** From an <input type="file"> selection (files or a folder). */
export function filesFromFileList(list: FileList | readonly File[]): IntakeFile[] {
  return Array.from(list, (file) => ({
    file,
    relativePath: file.webkitRelativePath || null,
  }));
}

function readFileEntry(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

/** readEntries returns results in batches; call it until it returns none. */
async function readAllDirectoryEntries(directory: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = directory.createReader();
  const entries: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    if (batch.length === 0) return entries;
    entries.push(...batch);
  }
}

async function collectEntry(entry: FileSystemEntry, out: IntakeFile[]): Promise<void> {
  if (entry.isFile) {
    try {
      const file = await readFileEntry(entry as FileSystemFileEntry);
      out.push({ file, relativePath: entry.fullPath.replace(/^\//, '') || null });
    } catch {
      // Unreadable entries (permissions, removed meanwhile) are skipped.
    }
    return;
  }
  if (entry.isDirectory) {
    const children = await readAllDirectoryEntries(entry as FileSystemDirectoryEntry);
    for (const child of children) {
      await collectEntry(child, out);
    }
  }
}

/**
 * From a drop event. Dropped folders are walked recursively.
 * Must be called synchronously inside the drop handler: DataTransfer items
 * become inaccessible once the event has been dispatched.
 */
export function filesFromDataTransfer(dataTransfer: DataTransfer): Promise<IntakeFile[]> {
  const items = Array.from(dataTransfer.items).filter((item) => item.kind === 'file');
  const entries = items.map((item) => item.webkitGetAsEntry?.() ?? null);

  if (entries.length === 0 || entries.some((entry) => entry === null)) {
    // Entry API unavailable: fall back to the flat file list.
    return Promise.resolve(filesFromFileList(dataTransfer.files));
  }

  return (async () => {
    const out: IntakeFile[] = [];
    for (const entry of entries as FileSystemEntry[]) {
      await collectEntry(entry, out);
    }
    return out;
  })();
}

/** True if a drag operation carries files (as opposed to text or links). */
export function dragHasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}
