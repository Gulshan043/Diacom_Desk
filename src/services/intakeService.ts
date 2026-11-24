import { releaseAllImages, releaseImages } from '@/lib/cornerstone/imageIds';
import { clearImageLoadFailures } from '@/lib/cornerstone/loadProgress';
import { clearThumbnails, forgetThumbnails } from '@/lib/cornerstone/thumbnails';
import { runIntake } from '@/lib/intake/runIntake';
import type { TemporarySessionSource } from '@/lib/sources/sessionSource';
import { fileSources } from '@/lib/sources/sourceRegistry';
import { clearSavedLibrary, removeFromLibrary, saveToLibrary } from '@/services/libraryService';
import { offerSignIn } from '@/services/signInOffer';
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

export interface ImportOptions {
  /**
   * The files and folders picked or dropped as File System Access handles,
   * when the browser provides them. The files' origins refer to these; the
   * import can then be reopened after a reload. Without them the files are
   * held for this session only.
   */
  roots?: readonly FileSystemHandle[] | null;
  name?: string;
}

/**
 * Reads the given files (and the files inside ZIP archives) locally and adds
 * the displayable images to the dataset, then saves them to the library.
 * Nothing is uploaded: files are only read through the File API.
 */
export async function importFiles(files: readonly IntakeFile[], options: ImportOptions = {}): Promise<void> {
  if (activeImport || files.length === 0) return;

  const controller = new AbortController();
  activeImport = controller;
  const store = useViewerStore.getState();
  store.beginIntake(files.length);
  let lastProgressAt = 0;
  let lastPhase = 'reading';
  // Each import is one source: through picked handles when the browser gives
  // them (reopened in place after a reload), else held for this session.
  const name = options.name ?? importName(files);
  const roots = options.roots && options.roots.length > 0 ? options.roots : null;
  const handleSource = roots ? fileSources.createFileSystemSource(name, roots) : null;
  const sessionSource = handleSource ? null : fileSources.createSessionSource(name);
  const source = (handleSource ?? sessionSource)!;
  // A file without a handle in a handle import (not expected) is held for the session instead.
  let extraSession: TemporarySessionSource | null = null;
  const ensureSession = () => sessionSource ?? (extraSession ??= fileSources.createSessionSource(name));
  const before = store.instances;
  // Images whose files can never be read again in this session (restored
  // after a reload, opened without folder access): importing them again
  // relinks them instead of counting as duplicates.
  const known = store.instanceOrder.filter((id) => !fileSources.isRestoredSessionFile(before[id]?.fileId ?? ''));

  try {
    const result = await runIntake(files, {
      knownInstanceIds: new Set(known),
      registerFile: (file, relativePath, origin, uid) =>
        handleSource && origin ? handleSource.add(origin, file.name, uid) : ensureSession().add(file, relativePath),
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
      // Relinked images: their old files go, and open panes reload them.
      const relinked = result.instances.flatMap((instance) => before[instance.id]?.fileId ?? []);
      useViewerStore.getState().completeIntake(result);
      if (relinked.length > 0) {
        releaseImages(relinked);
        forgetThumbnails(relinked);
        fileSources.forget(relinked);
        useViewerStore.getState().bumpFileAccessRevision();
      }
    }
    // Nothing accepted (or cancelled): the source has nothing to serve.
    for (const s of [source, extraSession]) {
      if (s && (result.aborted || s.size === 0)) fileSources.dispose(s.id);
    }
    if (!result.aborted) {
      for (const s of [source, extraSession]) {
        if (!s || s.size === 0) continue;
        const accepted = result.instances.filter((instance) => instance.fileId.startsWith(`${s.id}:`));
        await saveToLibrary(s, accepted);
      }
      if (result.instances.length > 0) offerSignIn();
    }
  } catch (error) {
    for (const s of [source, extraSession]) if (s) fileSources.dispose(s.id);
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
 * The saved study list is kept (signing out).
 */
export function closeDataset(): void {
  cancelImport();
  useViewerStore.getState().resetDataset();
  clearThumbnails();
  releaseAllImages();
  clearImageLoadFailures();
  fileSources.clear();
}

/** Close all: closes every image and empties the saved study list too. */
export function clearDataset(): void {
  closeDataset();
  void clearSavedLibrary();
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
  const instanceIds = study.series.flatMap((s) => s.instanceIds);
  const fileIds = instanceIds.map((id) => state.instances[id]?.fileId ?? '');
  const live = fileIds.filter(Boolean);
  // Update the store first: an open viewport unmounts before its images go.
  state.removeStudy(studyInstanceUID);
  releaseImages(live);
  forgetThumbnails(live);
  fileSources.forget(live);
  void removeFromLibrary(instanceIds);
}
