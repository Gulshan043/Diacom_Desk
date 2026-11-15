import { releaseAllImages, releaseImages } from '@/lib/cornerstone/imageIds';
import { clearImageLoadFailures } from '@/lib/cornerstone/loadProgress';
import { clearThumbnails, forgetThumbnails } from '@/lib/cornerstone/thumbnails';
import { fileRegistry } from '@/lib/intake/fileRegistry';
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
 * Reads the given files (and the files inside ZIP archives) locally and adds the displayable images to the
 * dataset. Nothing is uploaded: files are only read through the File API.
 */
export async function importFiles(files: readonly IntakeFile[]): Promise<void> {
  if (activeImport || files.length === 0) return;

  const controller = new AbortController();
  activeImport = controller;
  const store = useViewerStore.getState();
  store.beginIntake(files.length);
  let lastProgressAt = 0;
  let lastPhase = 'reading';

  try {
    const result = await runIntake(files, {
      knownInstanceIds: new Set(store.instanceOrder),
      registerFile: (file) => fileRegistry.register(file),
      signal: controller.signal,
      onProgress: ({ phase, processed, total }) => {
        const now = performance.now();
        if (processed === total || phase !== lastPhase || now - lastProgressAt >= PROGRESS_INTERVAL_MS) {
          lastProgressAt = now;
          lastPhase = phase;
          useViewerStore.getState().setIntakeProgress(processed, total, phase);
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

/**
 * Removes one study from the session: its images, measurements, thumbnails
 * and file handles. The files on disk are not touched.
 */
export function removeStudy(studyInstanceUID: string): void {
  const state = useViewerStore.getState();
  if (state.intake.status === 'running') return;
  const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
  if (!study) return;
  const fileIds = study.series.flatMap((s) => s.instanceIds.map((id) => state.instances[id]?.fileId ?? ''));
  const live = fileIds.filter(Boolean);
  // Update the store first: an open viewport unmounts before its images go.
  state.removeStudy(studyInstanceUID);
  releaseImages(live);
  forgetThumbnails(live);
  for (const fileId of live) fileRegistry.remove(fileId);
}
