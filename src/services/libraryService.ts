import {
  adoptLegacyLibrary,
  clearLibrary,
  deleteInstances,
  isLibrarySupported,
  libraryOwner,
  loadLibrary,
  saveImport,
  saveSource,
  setLibraryOwner,
  type InstanceRecord,
  type SourceRecord,
} from '@/lib/library/libraryDb';
import { FileUnavailableError, sourceIdOf, type FileSource } from '@/lib/sources/fileSource';
import { FileSystemAccessSource, RestoredSessionSource } from '@/lib/sources/fileSystemAccessSource';
import { pickDirectory, pickFileHandles } from '@/lib/sources/fsAccess';
import { fileSources } from '@/lib/sources/sourceRegistry';
import { useViewerStore, type SourceAction } from '@/store/viewerStore';
import type { DicomInstance } from '@/types/dicom';

/**
 * Keeps a signed-in user's study list across reloads: every import is saved
 * to their local library (IndexedDB, one per user) with the way back to its
 * files, and restored when they are signed in. Signed out, nothing is saved.
 * The list never leaves the browser (accounts live on the server, studies do
 * not), and no DICOM data is copied: files picked with the File System
 * Access API are read again from where they are;
 * files chosen with a plain file input cannot be reopened by the browser, so
 * their studies come back listed and are relinked by choosing them again.
 */

/** The preference is per user: each signed-in user decides for their own list. */
const rememberKey = (userId: string) => `medlens.rememberStudies.${userId}`;

/** A signed-in user's "Remember studies on this device" preference; on unless they turned it off. */
export function readRememberStudies(userId: string): boolean {
  try {
    return localStorage.getItem(rememberKey(userId)) !== 'false';
  } catch {
    return true;
  }
}

/** Only a signed-in user's studies are saved, and only while they want them remembered. */
function canSave(): boolean {
  return isLibrarySupported() && libraryOwner() !== null && useViewerStore.getState().rememberStudies;
}

const hasLibrary = () => isLibrarySupported() && libraryOwner() !== null;

function reportSaveFailure(error: unknown): void {
  console.warn('[DICOM Desk] Could not save the study list', error);
  const full = error instanceof DOMException && error.name === 'QuotaExceededError';
  useViewerStore.getState().setError({
    title: 'The study list could not be saved',
    message: full
      ? 'This browser has no storage space left for MedLens. The studies stay open until you reload the page.'
      : 'The studies stay open until you reload the page, but will not be listed after a reload.',
  });
}

function sourceRecord(source: FileSource): SourceRecord {
  return {
    id: source.id,
    kind: source instanceof FileSystemAccessSource ? 'fs-access' : 'session',
    name: source.name,
    handles: source instanceof FileSystemAccessSource ? [...source.handles] : [],
    importedAt: Date.now(),
  };
}

/** Saves the instances an import accepted, with the source that serves them. */
export async function saveToLibrary(source: FileSource, instances: readonly DicomInstance[]): Promise<void> {
  if (!canSave() || instances.length === 0) return;
  const savedAt = Date.now();
  const records: InstanceRecord[] = instances.map((instance) => ({
    ...instance,
    sourceId: source.id,
    studyInstanceUID: instance.metadata.studyInstanceUID,
    seriesInstanceUID: instance.metadata.seriesInstanceUID,
    origin: source instanceof FileSystemAccessSource ? (source.originOf(instance.fileId) ?? null) : null,
    savedAt,
  }));
  try {
    await saveImport(sourceRecord(source), records);
  } catch (error) {
    reportSaveFailure(error);
  }
}

/** Removes instances from the saved library (Remove study). */
export async function removeFromLibrary(instanceIds: readonly string[]): Promise<void> {
  if (!hasLibrary()) return;
  try {
    await deleteInstances(instanceIds);
  } catch (error) {
    console.warn('[DICOM Desk] Could not update the saved study list', error);
  }
}

/** Empties the signed-in user's saved library (Close all). */
export async function clearSavedLibrary(): Promise<void> {
  if (!hasLibrary()) return;
  try {
    await clearLibrary();
  } catch (error) {
    console.warn('[DICOM Desk] Could not clear the saved study list', error);
  }
}

/**
 * Turns "Remember studies on this device" on or off. Off forgets what was
 * saved (the open studies stay open); on saves what is loaded from now on.
 */
export async function setRememberStudies(remember: boolean): Promise<void> {
  const owner = libraryOwner();
  if (!owner) return;
  useViewerStore.getState().setRememberStudies(remember);
  try {
    localStorage.setItem(rememberKey(owner), String(remember));
  } catch {
    // Storage blocked: the choice lasts for this session.
  }
  if (!remember) await clearSavedLibrary();
}

let opening: Promise<void> = Promise.resolve();
/** The user whose list should be showing: changes at once, while restores run one after another. */
let wantedOwner: string | null = null;

/**
 * Switches the saved library to the signed-in user (null: signed out, so
 * nothing is saved or restored) and lists their saved studies. Sources are
 * registered without touching their handles, so no permission prompt
 * appears, and no image is read or decoded here.
 */
export function openLibraryFor(userId: string | null): Promise<void> {
  wantedOwner = userId;
  useViewerStore.getState().setRestoringLibrary(true);
  // Queued: signing in and out quickly must not interleave two restores.
  opening = opening
    .then(() => restoreFor(userId))
    .finally(() => {
      // Done when the list being restored is the one wanted; a later sign-in's restore is still to come.
      if (wantedOwner === userId) useViewerStore.getState().setRestoringLibrary(false);
    });
  return opening;
}

async function restoreFor(userId: string | null): Promise<void> {
  if (!isLibrarySupported() || wantedOwner !== userId) return;
  setLibraryOwner(userId);
  const remember = userId !== null && readRememberStudies(userId);
  useViewerStore.getState().setRememberStudies(remember);
  if (!userId || !remember) return;
  let contents;
  try {
    await adoptLegacyLibrary().catch((error: unknown) =>
      console.warn('[DICOM Desk] Could not move the earlier study list to this account', error),
    );
    contents = await loadLibrary();
  } catch (error) {
    console.warn('[DICOM Desk] Could not read the saved study list', error);
    return;
  }
  // Signed out (or another user signed in) while reading: this list must not appear.
  if (wantedOwner !== userId) return;

  for (const record of contents.sources) {
    if (fileSources.get(record.id)) continue;
    fileSources.register(
      record.kind === 'fs-access'
        ? new FileSystemAccessSource(record.id, record.name, record.handles)
        : new RestoredSessionSource(record.id, record.name),
    );
  }

  const instances: DicomInstance[] = [];
  for (const record of contents.instances) {
    const source = fileSources.get(record.sourceId);
    if (source instanceof FileSystemAccessSource && record.origin) {
      source.restore(record.fileId, record.origin, record.fileName, record.id);
    } else if (source instanceof RestoredSessionSource) {
      source.restore(record.fileId);
    } else {
      continue;
    }
    const { id, fileId, fileName, relativePath, fileSize, metadata } = record;
    instances.push({ id, fileId, fileName, relativePath, fileSize, metadata });
  }
  useViewerStore.getState().restoreLibrary(instances);
}

/** Reconnect: asks the browser for read access to a source's folder or files again. Call from a click. */
export async function reconnectSource(sourceId: string): Promise<void> {
  const source = fileSources.get(sourceId);
  if (!source) return;
  try {
    if ((await source.reconnect()) === 'granted') useViewerStore.getState().bumpFileAccessRevision();
  } catch (error) {
    console.warn('[DICOM Desk] Reconnect failed', error);
  }
}

/**
 * Relink: lets the user locate a moved or renamed folder (or picked files and
 * archives, matched by name), then saves the new handles. Call from a click.
 */
export async function relinkSource(sourceId: string): Promise<void> {
  const source = fileSources.get(sourceId);
  if (!(source instanceof FileSystemAccessSource)) return;
  const roots = source.handles;
  const replacements = new Map<number, FileSystemHandle>();
  if (roots.length === 1 && roots[0]?.kind === 'directory') {
    const directory = await pickDirectory();
    if (directory) replacements.set(0, directory);
  } else {
    const picked = await pickFileHandles({ zip: roots.every((root) => /\.zip$/i.test(root.name)) });
    for (const handle of picked) {
      const index = roots.findIndex((root) => root.kind === 'file' && root.name === handle.name);
      if (index >= 0) replacements.set(index, handle);
      else if (roots.length === 1) replacements.set(0, handle);
    }
  }
  if (replacements.size === 0) return;
  source.relink(replacements);
  if (canSave()) {
    try {
      await saveSource({ ...sourceRecord(source), handles: [...source.handles] });
    } catch (error) {
      reportSaveFailure(error);
    }
  }
  useViewerStore.getState().bumpFileAccessRevision();
}

/** The action that can make an unreadable file readable again, for the pane's error state. */
export function sourceActionFor(error: unknown): SourceAction | undefined {
  if (!(error instanceof FileUnavailableError)) return undefined;
  const sourceId = sourceIdOf(error.fileId);
  const source = sourceId ? fileSources.get(sourceId) : undefined;
  if (!sourceId || !source) return undefined;
  const kind = error.access === 'prompt' ? 'reconnect' : source.kind === 'fs-access' ? 'relink' : 'reimport';
  return { kind, sourceId, sourceName: source.name };
}
