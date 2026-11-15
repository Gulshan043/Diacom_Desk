import { releaseAllImages } from '@/lib/cornerstone/imageIds';
import { clearImageLoadFailures } from '@/lib/cornerstone/loadProgress';
import { clearThumbnails } from '@/lib/cornerstone/thumbnails';
import { fileRegistry } from '@/lib/intake/fileRegistry';
import { pickFiles } from '@/lib/intake/pickFiles';
import { runIntake } from '@/lib/intake/runIntake';
import { useViewerStore } from '@/store/viewerStore';
import type { IntakeFile } from '@/types/intake';

/** Progress is pushed to the store at most this often, to limit re-renders. */
const PROGRESS_INTERVAL_MS = 80;

let activeImport: AbortController | null = null;

export function isImportRunning(): boolean {
  return activeImport !== null;
}

/**
 * Reads the given files locally and adds the displayable images to the
 * dataset. Nothing is uploaded: files are only read through the File API.
 */
export async function importFiles(files: readonly IntakeFile[]): Promise<void> {
  if (activeImport || files.length === 0) return;

  const controller = new AbortController();
  activeImport = controller;
  const store = useViewerStore.getState();
  store.beginIntake(files.length);
  let lastProgressAt = 0;

  try {
    const result = await runIntake(files, {
      knownInstanceIds: new Set(store.instanceOrder),
      registerFile: (file) => fileRegistry.register(file),
      signal: controller.signal,
      onProgress: ({ processed, total }) => {
        const now = performance.now();
        if (processed === total || now - lastProgressAt >= PROGRESS_INTERVAL_MS) {
          lastProgressAt = now;
          useViewerStore.getState().setIntakeProgress(processed, total);
        }
      },
    });

    if (result.aborted) {
      useViewerStore.getState().abortIntake();
    } else {
      useViewerStore.getState().completeIntake(result);
    }
  } catch (error) {
    console.error('[DICOM Desk] Import failed', error);
    const { abortIntake, setError } = useViewerStore.getState();
    abortIntake();
    setError({
      title: 'Import failed',
      message: 'The selected files could not be processed. Please try again.',
    });
  } finally {
    if (activeImport === controller) activeImport = null;
  }
}

/** Opens the file (or folder) chooser and imports the selection. */
export async function chooseAndImport({ directory = false }: { directory?: boolean } = {}): Promise<void> {
  if (activeImport) return;
  await importFiles(await pickFiles({ directory }));
}

export function cancelImport(): void {
  activeImport?.abort();
}

/**
 * Closes all loaded images: forgets their files, unmounts the viewport (which
 * destroys its rendering engine) and releases Cornerstone's cached images.
 */
export function clearDataset(): void {
  cancelImport();
  useViewerStore.getState().resetDataset();
  clearThumbnails();
  releaseAllImages();
  clearImageLoadFailures();
  fileRegistry.clear();
}
