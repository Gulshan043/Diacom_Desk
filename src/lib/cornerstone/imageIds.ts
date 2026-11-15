import { fileRegistry } from '@/lib/intake/fileRegistry';
import { getCornerstone, type CornerstoneModules } from './initCornerstone';

const DICOMFILE_PREFIX = 'dicomfile:';
const imageIdByFileId = new Map<string, string>();

export function requireCornerstone(): CornerstoneModules {
  const cs = getCornerstone();
  if (!cs) throw new Error('Cornerstone3D has not been initialised.');
  return cs;
}

/**
 * The `dicomfile:` image id for a registered file. The File is handed to the
 * image loader's file manager on first use only, so selecting a series
 * registers just that series' files.
 */
export function imageIdForFile(fileId: string): string {
  const existing = imageIdByFileId.get(fileId);
  if (existing) return existing;
  const file = fileRegistry.get(fileId);
  if (!file) throw new Error(`No file is registered under ${fileId}.`);
  const imageId = requireCornerstone().dicomImageLoader.wadouri.fileManager.add(file);
  imageIdByFileId.set(fileId, imageId);
  return imageId;
}

/** The image id of a file already handed to the loader, without registering it. */
export function registeredImageId(fileId: string): string | undefined {
  return imageIdByFileId.get(fileId);
}

/** The file behind a `dicomfile:` image id registered by imageIdForFile. */
export function fileIdForImageId(imageId: string): string | undefined {
  for (const [fileId, id] of imageIdByFileId) {
    if (id === imageId) return fileId;
  }
  return undefined;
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
  }
  if (!cs || imageIds.size === 0) return;
  const { core, dicomImageLoader, tools } = cs;
  for (const annotation of tools.annotation.state.getAllAnnotations()) {
    const referenced = annotation.metadata?.referencedImageId;
    if (annotation.annotationUID && referenced && imageIds.has(referenced)) {
      tools.annotation.state.removeAnnotation(annotation.annotationUID);
    }
  }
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
    core.cache.purgeCache();
    for (const imageId of imageIdByFileId.values()) {
      dicomImageLoader.wadouri.fileManager.remove(Number(imageId.slice(DICOMFILE_PREFIX.length)));
    }
    dicomImageLoader.wadouri.dataSetCacheManager.purge();
    metadata.utilities.clearCacheData();
  }
  imageIdByFileId.clear();
}
