import { releaseAllImages, releaseImages } from '@/lib/cornerstone/imageIds';
import { clearImageLoadFailures } from '@/lib/cornerstone/loadProgress';
import { clearThumbnails, forgetThumbnails } from '@/lib/cornerstone/thumbnails';
import { runIntake } from '@/lib/intake/runIntake';
import { fileSources } from '@/lib/sources/sourceRegistry';
import { useViewerStore } from '@/store/viewerStore';
import type { IntakeFile } from '@/types/intake';

/** Progress is pushed to the store at most this often, to limit re-renders. */
const PROGRESS_INTERVAL_MS = 80;

let activeImport: AbortController | null = null;

export function isImportRunning(): boolean {
  return activeImport !== null;
}

/** A name for an import's source: its top folder or archive, else a file count. */
function importName(files: readonly IntakeFile[]): string {
  const first = files[0];
  const top = first?.relativePath?.split('/')[0];
  if (top && files.every((f) => f.relativePath?.startsWith(`${top}/`))) return top;
  return files.length === 1 && first ? first.file.name : `${files.length} files`;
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
  // Each import is one source; files chosen with an input or dropped live for this session.
  const source = fileSources.createSessionSource(importName(files));

  try {
    const result = await runIntake(files, {
      knownInstanceIds: new Set(store.instanceOrder),
      registerFile: (file, relativePath) => source.add(file, relativePath),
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
    // Nothing accepted (or cancelled): the source has nothing to serve.
    if (result.aborted || result.instances.length === 0) fileSources.dispose(source.id);
  } catch (error) {
    fileSources.dispose(source.id);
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
  fileSources.clear();
}

/**
 * Removes one study from the session: its images, measurements, thumbnails
 * and the files its source holds. The files on disk are not touched.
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
  fileSources.forget(live);
}
