import { getCornerstone } from './initCornerstone';
import { registeredImageId } from './imageIds';

/**
 * How much of a series has been decoded into Cornerstone's image cache, read
 * from the cache itself. Images that failed to decode count as settled, so a
 * series with a broken file still finishes loading.
 */
export interface SeriesLoadProgress {
  loaded: number;
  failed: number;
  total: number;
}

const failedImageIds = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
let frame = 0;
let subscribed = false;

function notify(): void {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    version++;
    for (const listener of listeners) listener();
  });
}

function onFailure(event: Event): void {
  const imageId = (event as CustomEvent<{ imageId?: string }>).detail?.imageId;
  if (imageId) failedImageIds.add(imageId);
  notify();
}

function ensureSubscribed(): void {
  const cs = getCornerstone();
  if (subscribed || !cs) return;
  const { Events } = cs.core.Enums;
  for (const name of [Events.IMAGE_CACHE_IMAGE_ADDED, Events.IMAGE_CACHE_IMAGE_REMOVED, Events.IMAGE_LOADED]) {
    cs.core.eventTarget.addEventListener(name, notify);
  }
  // IMAGE_LOAD_FAILED comes from the image loader (prefetch, thumbnails);
  // IMAGE_LOAD_ERROR from the viewport's own GPU load path.
  cs.core.eventTarget.addEventListener(Events.IMAGE_LOAD_FAILED, onFailure);
  cs.core.eventTarget.addEventListener(Events.IMAGE_LOAD_ERROR, onFailure);
  subscribed = true;
}

/** Calls `listener` (at most once per frame) when images are cached, evicted or fail. */
export function subscribeToImageLoads(listener: () => void): () => void {
  ensureSubscribed();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Changes whenever subscribers are notified; a snapshot key for React. */
export function getImageLoadVersion(): number {
  return version;
}

export function getSeriesLoadProgress(fileIds: readonly string[]): SeriesLoadProgress {
  const cache = getCornerstone()?.core.cache;
  let loaded = 0;
  let failed = 0;
  if (cache) {
    for (const fileId of fileIds) {
      // Files never handed to the loader cannot be cached yet.
      const imageId = registeredImageId(fileId);
      if (!imageId) continue;
      if (cache.isLoaded(imageId)) loaded++;
      else if (failedImageIds.has(imageId)) failed++;
    }
  }
  return { loaded, failed, total: fileIds.length };
}

/** Forgets recorded failures; called when every image is released. */
export function clearImageLoadFailures(): void {
  failedImageIds.clear();
  notify();
}
