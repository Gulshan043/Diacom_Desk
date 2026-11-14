/**
 * Build-time replacement for @cornerstonejs/tools/utilities/registerComputeWorker.js
 * (wired up in next.config.ts).
 *
 * The original registers a "compute" web worker whose own bundle imports this
 * module again, so the worker chunk spawns itself. That cycle deadlocks
 * Turbopack production builds and leaves webpack unable to give the chunks
 * stable hashes, which sends the dev server into an endless reload loop.
 *
 * The worker only serves segmentation statistics and labelmap contours, which
 * DICOM Desk does not use. Failing loudly makes any future use obvious.
 */
export function registerComputeWorker(): void {
  throw new Error(
    'The Cornerstone segmentation compute worker is not bundled in DICOM Desk (see src/lib/shims/registerComputeWorker.ts).',
  );
}
