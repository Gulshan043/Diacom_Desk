import { requireCornerstone, resolveImageId } from './imageIds';

/** A render that has not finished by then is abandoned so the queue keeps moving. */
const RENDER_TIMEOUT_MS = 15_000;

const thumbnails = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();

/** Renders one thumbnail at a time, so previews never compete with the main image. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer = 0;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('Thumbnail render timed out')), ms);
    }),
  ]).finally(() => window.clearTimeout(timer));
}

/**
 * Decodes the image through Cornerstone's loader and image cache, then draws
 * it with Cornerstone's CPU renderer (default window/level, aspect fitted).
 *
 * Deliberately not core.utilities.loadImageToCanvas: its GPU path renders
 * through a shared off-screen engine whose render handshake can stall (seen
 * with overlapping calls in development and with every call in production
 * builds), and its CPU path caches images as RGBA, which the GPU viewport
 * would then reuse for colour images. Loading here without useRGBA, as the
 * viewport does, keeps one correct cache entry for both.
 */
async function render(fileId: string, sizePx: number): Promise<string> {
  const { core } = requireCornerstone();
  const imageId = await resolveImageId(fileId);
  const image = await withTimeout(
    // No useRGBA flag: like the stack viewport, keep the native pixel format.
    core.imageLoader.loadAndCacheImage(imageId, {
      priority: -5,
      requestType: core.Enums.RequestType.Thumbnail,
    }),
    RENDER_TIMEOUT_MS,
  );
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const { modality } = core.metaData.get('generalSeriesModule', imageId) ?? {};
  // The loader applies rescale slope/intercept to the pixel data up front.
  // Mark it, as loadImageToCanvas and the stack viewport do, so the CPU
  // renderer does not apply the intercept a second time (CT would be -1024 HU off).
  image.isPreScaled = image.isPreScaled || image.preScale?.scaled;
  await core.utilities.renderToCanvasCPU(canvas, image, modality);
  return canvas.toDataURL('image/png');
}

/**
 * A PNG data URL previewing the file's image at `sizePx` device pixels.
 * Each file is rendered once; later calls (remounts, Strict Mode) share it.
 */
export function getThumbnail(fileId: string, sizePx: number): Promise<string> {
  const key = `${fileId}@${sizePx}`;
  let pending = thumbnails.get(key);
  if (!pending) {
    pending = enqueue(() => render(fileId, sizePx));
    thumbnails.set(key, pending);
    // A failed preview (file unavailable until Reconnect) is tried again next time.
    const request = pending;
    request.catch(() => {
      if (thumbnails.get(key) === request) thumbnails.delete(key);
    });
  }
  return pending;
}

/** Forgets the thumbnails of the given files, at every size. */
export function forgetThumbnails(fileIds: readonly string[]): void {
  const ids = new Set(fileIds);
  for (const key of thumbnails.keys()) {
    if (ids.has(key.slice(0, key.lastIndexOf('@')))) thumbnails.delete(key);
  }
}

export function clearThumbnails(): void {
  thumbnails.clear();
}
