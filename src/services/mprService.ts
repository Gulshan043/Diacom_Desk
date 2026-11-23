import type { MprSession } from '@/lib/cornerstone/mprViewport';
import { copyImageToClipboard } from '@/services/clipboardService';
import { useViewerStore } from '@/store/viewerStore';

/**
 * Commands for the MPR view. The MPR panes register their session here, and
 * every change Cornerstone reports for a plane is written to the store, so
 * overlays, scrollbars and the toolbar follow what is actually on screen.
 * Commands without a plane act on the active one.
 */
let session: MprSession | null = null;

/** Called by the MPR view once its viewports show the volume. Returns the detach function. */
export function attachMprSession(mpr: MprSession): () => void {
  session = mpr;
  const store = useViewerStore.getState();
  mpr.viewportIds.forEach((_, plane) => store.setMprPlane(plane, mpr.report(plane)));
  const unsubscribe = mpr.onChange((plane, report) => useViewerStore.getState().setMprPlane(plane, report));
  return () => {
    unsubscribe();
    if (session === mpr) session = null;
  };
}

export function isMprOpen(): boolean {
  return useViewerStore.getState().mpr !== null;
}

/** Toolbar and M key: opens MPR for the active pane's series, or closes it. */
export function toggleMpr(): void {
  const { mpr, openMpr, closeMpr } = useViewerStore.getState();
  if (mpr) closeMpr();
  else openMpr();
}

const planeOrActive = (plane?: number) => plane ?? useViewerStore.getState().mpr?.activePlane ?? 0;

function isReady(): boolean {
  return session !== null && useViewerStore.getState().mpr?.load.status === 'ready';
}

/** Copies one plane's image to the clipboard. */
export function mprCopyPlane(plane?: number): void {
  const element = isReady() ? session?.elementOf(planeOrActive(plane)) : undefined;
  if (element) void copyImageToClipboard(element);
}

export function mprToggleInvert(): void {
  if (isReady()) session?.toggleInvert();
}

export function mprReset(): void {
  if (isReady()) session?.reset();
}

/** Moves a plane to a slice, clamped to the volume. */
export function mprGoToSlice(index: number, plane?: number): void {
  const p = planeOrActive(plane);
  const state = useViewerStore.getState().mpr?.planes[p];
  if (!isReady() || !state) return;
  const target = Math.min(Math.max(0, index), state.sliceCount - 1);
  if (target !== state.sliceIndex) session?.jumpToSlice(p, target);
}

export function mprStep(delta: number, plane?: number): void {
  const p = planeOrActive(plane);
  const state = useViewerStore.getState().mpr?.planes[p];
  if (state) mprGoToSlice(state.sliceIndex + delta, p);
}
