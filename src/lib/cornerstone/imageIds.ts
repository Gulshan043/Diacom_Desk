import { fileSources } from '@/lib/sources/sourceRegistry';
import { getCornerstone, type CornerstoneModules } from './initCornerstone';

const DICOMFILE_PREFIX = 'dicomfile:';
const imageIdByFileId = new Map<string, string>();
/** Files being fetched from their source, so concurrent requests share one image id. */
const pending = new Map<string, Promise<string>>();

export function requireCornerstone(): CornerstoneModules {
  const cs = getCornerstone();
  if (!cs) throw new Error('Cornerstone3D has not been initialised.');
  return cs;
}

/**
 * The `dicomfile:` image id for a file. On first use the File is fetched from
 * the source that owns it (asynchronously: a source may have to reopen a file
 * handle) and handed to the image loader's file manager, so displaying a
 * series fetches just that series' files. Rejects with FileUnavailableError
 * when the source cannot deliver the file.
 */
export function resolveImageId(fileId: string): Promise<string> {
  const existing = imageIdByFileId.get(fileId);
  if (existing) return Promise.resolve(existing);
  let request = pending.get(fileId);
  if (!request) {
    request = fileSources
      .getFile(fileId)
      .then((file) => {
        // Released while the file was being fetched: do not hand it to the loader.
        if (pending.get(fileId) !== request) throw new Error(`The file ${fileId} was released.`);
        const imageId = requireCornerstone().dicomImageLoader.wadouri.fileManager.add(file);
        imageIdByFileId.set(fileId, imageId);
        return imageId;
      })
      .finally(() => {
        if (pending.get(fileId) === request) pending.delete(fileId);
      });
    pending.set(fileId, request);
  }
  return request;
}

/** Image ids for several files, in order. Rejects if any file is unavailable. */
export function resolveImageIds(fileIds: readonly string[]): Promise<string[]> {
  return Promise.all(fileIds.map(resolveImageId));
}

/** The image id of a file already handed to the loader, without registering it. */
export function registeredImageId(fileId: string): string | undefined {
  return imageIdByFileId.get(fileId);
}

/** The file behind a `dicomfile:` image id made by resolveImageId. */
export function fileIdForImageId(imageId: string): string | undefined {
  for (const [fileId, id] of imageIdByFileId) {
    if (id === imageId) return fileId;
  }
  return undefined;
}

/**
 * Empties the undo history (Ctrl+Z) of measurement changes. Called when images
 * are released: undo must never bring back a measurement of a closed image.
 */
function clearMeasurementHistory(cs: CornerstoneModules): void {
  const history = cs.core.utilities.HistoryMemo.DefaultHistoryMemo;
  // Setting the size empties the history (Cornerstone has no clear()).
  history.size = history.size;
}

/**
 * Releases the images of the given files: their measurements, decoded pixels,
 * cached data set and the File reference held by the loader. Ids are never
 * reused (see releaseAllImages).
 */
export function releaseImages(fileIds: readonly string[]): void {
  const cs = getCornerstone();
  const imageIds = new Set<string>();
  for (const fileId of fileIds) {
    const imageId = imageIdByFileId.get(fileId);
    if (imageId) imageIds.add(imageId);
    imageIdByFileId.delete(fileId);
    pending.delete(fileId);
  }
  if (!cs || imageIds.size === 0) return;
  const { core, dicomImageLoader, tools } = cs;
  for (const annotation of tools.annotation.state.getAllAnnotations()) {
    const referenced = annotation.metadata?.referencedImageId;
    if (annotation.annotationUID && referenced && imageIds.has(referenced)) {
      tools.annotation.state.removeAnnotation(annotation.annotationUID);
    }
  }
  clearMeasurementHistory(cs);
  for (const imageId of imageIds) {
    if (core.cache.getImageLoadObject(imageId)) core.cache.removeImageLoadObject(imageId, { force: true });
    dicomImageLoader.wadouri.dataSetCacheManager.unload(imageId);
    dicomImageLoader.wadouri.fileManager.remove(Number(imageId.slice(DICOMFILE_PREFIX.length)));
  }
}

/**
 * Releases every image: decoded pixels in the image cache, naturalised
 * metadata, the File references held by the loader, and all measurements.
 *
 * Entries are removed one by one rather than with fileManager.purge(), which
 * restarts numbering at dicomfile:0. Never reusing an id guarantees that a
 * decode still in flight for a closed file cannot be served for a new one.
 */
export function releaseAllImages(): void {
  const cs = getCornerstone();
  if (cs) {
    const { core, dicomImageLoader, metadata, tools } = cs;
    tools.annotation.selection.deselectAnnotation();
    tools.annotation.state.removeAllAnnotations();
    clearMeasurementHistory(cs);
    core.cache.purgeCache();
    for (const imageId of imageIdByFileId.values()) {
      dicomImageLoader.wadouri.fileManager.remove(Number(imageId.slice(DICOMFILE_PREFIX.length)));
    }
    dicomImageLoader.wadouri.dataSetCacheManager.purge();
    metadata.utilities.clearCacheData();
  }
  imageIdByFileId.clear();
  pending.clear();
}
