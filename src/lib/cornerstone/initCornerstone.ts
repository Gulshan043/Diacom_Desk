/**
 * One-time, browser-only initialisation of Cornerstone3D.
 *
 * - Cornerstone is imported dynamically, so it is never evaluated during
 *   server rendering and is split out of the initial bundle.
 * - The init promise is memoised. React Strict Mode, remounts and concurrent
 *   callers all share one initialisation. This matters because the DICOM image
 *   loader's init() purges the image cache every time it runs.
 * - A failed attempt is forgotten so the caller can retry.
 */

// Type-only Cornerstone import inside: safe to load statically.
import { outlineToolCursors } from './cursors';

export interface CornerstoneEnvironment {
  /** 'cpu' when WebGL is unavailable and Cornerstone fell back to CPU rendering. */
  backend: 'gpu' | 'cpu';
  /** GPU renderer string reported by WebGL, if any. */
  renderer: string | null;
  /** WebGL is backed by a software rasteriser (rendering may be slow). */
  softwareRasterizer: boolean;
  maxTextureSize: number | null;
  decodeWorkers: number;
}

export interface CornerstoneModules {
  core: typeof import('@cornerstonejs/core');
  dicomImageLoader: typeof import('@cornerstonejs/dicom-image-loader');
  tools: typeof import('@cornerstonejs/tools');
  metadata: typeof import('@cornerstonejs/metadata');
}

let initPromise: Promise<CornerstoneEnvironment> | null = null;
let modules: CornerstoneModules | null = null;

/** The initialised Cornerstone modules, or null before initialisation. */
export function getCornerstone(): CornerstoneModules | null {
  return modules;
}

const GIB = 1024 ** 3;

/**
 * Cornerstone's image cache defaults to 3 GiB on every device. Use a quarter
 * of the reported device memory instead, between 512 MiB and 3 GiB.
 * Least-recently-used images are evicted beyond this size.
 */
function imageCacheBytes(): number {
  const deviceMemoryGiB = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return Math.round(Math.min(3 * GIB, Math.max(GIB / 2, (deviceMemoryGiB * GIB) / 4)));
}

function decodeWorkerCount(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2;
  // Each worker instantiates the WASM codecs; a few are plenty for stack viewing.
  return Math.min(4, Math.max(1, Math.floor(cores / 2)));
}

async function initialise(): Promise<CornerstoneEnvironment> {
  const [core, dicomImageLoader, tools, metadata] = await Promise.all([
    import('@cornerstonejs/core'),
    import('@cornerstonejs/dicom-image-loader'),
    import('@cornerstonejs/tools'),
    import('@cornerstonejs/metadata'),
  ]);

  // Core: detects WebGL and falls back to CPU rendering when it is missing.
  core.init();
  core.cache.setMaxCacheSize(imageCacheBytes());

  // Image loader: registers the dicomfile:/wadouri: loaders, the default
  // @cornerstonejs/metadata providers, and the decode web workers.
  const decodeWorkers = decodeWorkerCount();
  dicomImageLoader.init({ maxWebWorkers: decodeWorkers });

  // Tools: global input and annotation event listeners.
  tools.init();
  // White cursors with a dark outline, visible on dark and bright anatomy alike.
  outlineToolCursors(tools.cursors);

  let capabilities: ReturnType<typeof core.getRenderingCapabilities> | null = null;
  try {
    capabilities = core.getRenderingCapabilities();
  } catch {
    // Capability probing is informational only.
  }

  modules = { core, dicomImageLoader, tools, metadata };
  if (process.env.NODE_ENV === 'development') {
    // Debugging aid for the browser console and browser tests; never in production builds.
    (window as unknown as { __dicomDesk?: CornerstoneModules }).__dicomDesk = modules;
  }
  return {
    backend: core.getShouldUseCPURendering() ? 'cpu' : 'gpu',
    renderer: capabilities?.renderer || null,
    softwareRasterizer: capabilities?.softwareRasterizer ?? false,
    maxTextureSize: capabilities?.maxTextureSize ?? null,
    decodeWorkers,
  };
}

export function initCornerstone(): Promise<CornerstoneEnvironment> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Cornerstone3D can only be initialised in the browser.'));
  }
  initPromise ??= initialise().catch((error: unknown) => {
    initPromise = null;
    throw error;
  });
  return initPromise;
}
