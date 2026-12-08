import { captureViewportImage } from '@/lib/cornerstone/captureImage';
import type { CaptureRegion } from '@/lib/cornerstone/captureRegion';
import { fileIdForImageId, registeredImageId } from '@/lib/cornerstone/imageIds';
import { getCornerstone } from '@/lib/cornerstone/initCornerstone';
import { isDerivedTool } from '@/lib/cornerstone/derivedMeasurements';
import { summarizeAnnotation, type AnnotationLike } from '@/lib/cornerstone/measurements';
import { imageGeometry } from '@/lib/cornerstone/measurementTools';
import type { StackViewportController } from '@/lib/cornerstone/stackViewport';
import { nextPrimaryTool, type PrimaryTool } from '@/lib/cornerstone/toolPlan';
import type { ViewportTools } from '@/lib/cornerstone/viewportTools';
import type { TransformAction } from '@/lib/viewTransform';
import { copyImageToClipboard } from '@/services/clipboardService';
import { isMprOpen, mprGoToSlice, mprReset, mprStep, mprToggleInvert } from '@/services/mprService';
import { selectCanCine, selectPaneSeries, useViewerStore, type ImageMeasurement } from '@/store/viewerStore';

/**
 * Connects UI commands (toolbar, keyboard) to the mounted viewports. After each
 * command the result is read back from Cornerstone and written to the store,
 * so the toolbar always reflects Cornerstone's actual state. Commands without
 * a pane act on the active pane.
 */
let tools: ViewportTools | null = null;
const controllers = new Map<number, StackViewportController>();

/** Called by the viewer once its shared tool group exists. Returns the detach function. */
export function attachTools(viewerTools: ViewportTools): () => void {
  tools = viewerTools;
  const store = useViewerStore.getState();
  store.setActiveTool(viewerTools.setPrimaryTool(store.activeTool));
  const unsubscribeMeasurements = subscribeToMeasurements();
  syncMeasurements();
  return () => {
    unsubscribeMeasurements();
    if (tools === viewerTools) tools = null;
  };
}

/** Called by a pane when its viewport is ready. Returns the detach function. */
export function attachPane(pane: number, controller: StackViewportController): () => void {
  controllers.set(pane, controller);
  const unsubscribe = controller.onViewChange((change) => {
    const { syncDisplayedImage, updateView, panes } = useViewerStore.getState();
    if (change.kind === 'image' && change.index !== panes[pane]?.imageIndex) {
      syncDisplayedImage(change.index, change.view, pane);
    } else {
      updateView(change.view, pane);
    }
  });
  return () => {
    unsubscribe();
    if (controllers.get(pane) === controller) controllers.delete(pane);
  };
}

function renderAll(): void {
  for (const controller of controllers.values()) controller.render();
}

/**
 * Mirrors Cornerstone's annotation state into the store whenever an
 * annotation is added, edited, removed or (de)selected. Dragging a handle
 * fires many events, so syncs are coalesced to one per animation frame.
 */
function subscribeToMeasurements(): () => void {
  const cs = getCornerstone();
  if (!cs) return () => undefined;
  const { Events } = cs.tools.Enums;
  const names = [
    Events.ANNOTATION_ADDED,
    Events.ANNOTATION_COMPLETED,
    Events.ANNOTATION_MODIFIED,
    Events.ANNOTATION_REMOVED,
    Events.ANNOTATION_SELECTION_CHANGE,
  ];
  let frame = 0;
  const schedule = () => {
    if (!frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        syncMeasurements();
      });
    }
  };
  for (const name of names) cs.core.eventTarget.addEventListener(name, schedule);
  return () => {
    cancelAnimationFrame(frame);
    for (const name of names) cs.core.eventTarget.removeEventListener(name, schedule);
  };
}

/** Reads every annotation from Cornerstone and stores them as measurements. */
export function syncMeasurements(): void {
  const cs = getCornerstone();
  if (!cs) return;
  const store = useViewerStore.getState();
  const selected = new Set(cs.tools.annotation.selection.getAnnotationsSelected());
  const instanceByFileId = new Map(Object.values(store.instances).map((i) => [i.fileId, i.id]));
  const measurements: ImageMeasurement[] = [];
  for (const annotation of cs.tools.annotation.state.getAllAnnotations() as AnnotationLike[]) {
    const { toolName, referencedImageId } = annotation.metadata;
    // The image's orientation and unit, for the measurements computed here (angles to its rows, distances).
    const geometry = isDerivedTool(toolName) && referencedImageId ? imageGeometry(referencedImageId) : undefined;
    const measurement = summarizeAnnotation(annotation, selected.has(annotation.annotationUID ?? ''), geometry);
    if (!measurement) continue;
    const fileId = fileIdForImageId(measurement.imageId);
    measurements.push({ ...measurement, instanceId: (fileId && instanceByFileId.get(fileId)) || null });
  }
  store.setMeasurements(measurements);
}

/** Highlights a measurement in the viewport (as clicking it there would). */
export function selectMeasurement(uid: string): void {
  const cs = getCornerstone();
  if (!cs) return;
  cs.tools.annotation.selection.setAnnotationSelected(uid, true, false);
  renderAll();
  syncMeasurements();
}

/** Deletes measurements as one undo step: Ctrl+Z brings them all back. */
export function deleteMeasurements(uids: readonly string[]): void {
  const cs = getCornerstone();
  if (!cs || uids.length === 0) return;
  const { state } = cs.tools.annotation;
  const found = uids.flatMap((uid) => {
    const annotation = state.getAnnotation(uid);
    return annotation ? [{ uid, annotation }] : [];
  });
  // Only with something to delete: an empty group would be left in the history.
  if (found.length > 0) {
    const history = cs.core.utilities.HistoryMemo.DefaultHistoryMemo;
    history.startGroupRecording();
    try {
      for (const { uid, annotation } of found) {
        // No element: undo returns the annotation to its own frame of reference, whichever pane shows it.
        cs.tools.AnnotationTool.createAnnotationMemo(null, annotation, { deleting: true });
        state.removeAnnotation(uid);
      }
    } finally {
      history.endGroupRecording();
    }
  }
  renderAll();
  syncMeasurements();
}

/**
 * Ctrl+Z: undoes the last change to the measurements (drawn, moved, edited,
 * erased or deleted), whichever image it was made on. Ctrl+Z while drawing
 * ends the drawing first; a half-drawn angle or Cobb angle is removed, and
 * that is the step undone. Not in MPR, where measurements are not shown.
 */
export function undoMeasurement(): void {
  const cs = getCornerstone();
  if (!cs || isMprOpen()) return;
  if (!abandonAllDrawing()) cs.core.utilities.HistoryMemo.DefaultHistoryMemo.undo();
  renderAll();
  syncMeasurements();
}

/** Ctrl+Y or Ctrl+Shift+Z: redoes the last undone measurement change. */
export function redoMeasurement(): void {
  const cs = getCornerstone();
  if (!cs || isMprOpen()) return;
  // Removing a half-drawn measurement is itself an undo; redoing it would bring the half measurement back.
  if (!abandonAllDrawing()) cs.core.utilities.HistoryMemo.DefaultHistoryMemo.redo();
  renderAll();
  syncMeasurements();
}

/** Deletes the measurements currently selected in the viewport. */
export function deleteSelectedMeasurements(): void {
  const cs = getCornerstone();
  if (!cs) return;
  deleteMeasurements(cs.tools.annotation.selection.getAnnotationsSelected());
}

/** Deletes every measurement drawn on the given instance. */
export function clearMeasurementsOnInstance(instanceId: string): void {
  const instance = useViewerStore.getState().instances[instanceId];
  if (!instance) return;
  // A file never handed to the loader has never been displayed, so it has no measurements.
  const imageId = registeredImageId(instance.fileId);
  if (!imageId) return;
  deleteMeasurements(
    useViewerStore
      .getState()
      .measurements.filter((m) => m.imageId === imageId)
      .map((m) => m.uid),
  );
}

function isPaneReady(pane: number): boolean {
  return controllers.has(pane) && useViewerStore.getState().panes[pane]?.viewport.status === 'ready';
}

export function selectTool(tool: PrimaryTool): void {
  const { setActiveTool } = useViewerStore.getState();
  abandonAllDrawing();
  // Without a viewer the choice is remembered and applied on attach.
  setActiveTool(tools ? tools.setPrimaryTool(tool) : tool);
}

/** Toolbar and keyboard: selects `tool`, or turns it off if it is already active. */
export function toggleTool(tool: PrimaryTool): void {
  selectTool(nextPrimaryTool(useViewerStore.getState().activeTool, tool));
}

/** Abandons the drawing in progress on every pane. Returns whether a half-drawn measurement was removed. */
function abandonAllDrawing(): boolean {
  let removed = false;
  for (const controller of controllers.values()) removed = abandonActiveDrawing(controller) || removed;
  return removed;
}

/**
 * Points of measurements drawn in more than one step: three-point angles (3)
 * and the tools drawn as two lines, like the Cobb angle (4).
 */
const POINTS_NEEDED: Partial<Record<string, number>> = {
  Angle: 3,
  Flatfoot: 3,
  CobbAngle: 4,
  CTR: 4,
  Goniometry: 4,
  TTTG: 4,
};

/**
 * Switching tools mid-drawing would leave the half-drawn annotation waiting
 * for input, and later clicks would complete it unexpectedly. A measurement
 * without all its points means nothing: Cornerstone's cancel removes a
 * half-drawn Cobb angle but keeps a half-drawn angle, so that is removed
 * here. Returns whether a half-drawn measurement was removed.
 */
function abandonActiveDrawing(controller: StackViewportController): boolean {
  const cs = getCornerstone();
  const uid = controller.cancelActiveDrawing();
  if (!cs || !uid) return false;
  tools?.endPendingEdits();
  const annotation = cs.tools.annotation.state.getAnnotation(uid);
  const needed = POINTS_NEEDED[annotation?.metadata?.toolName ?? ''];
  const halfDrawn =
    !annotation || (needed !== undefined && (annotation.data.handles?.points?.length ?? 0) < needed);
  if (!halfDrawn) return false;
  // Removed by undoing its own drawing steps, which are the latest ones, so
  // no undo step is left for it. Without such steps, simply removed.
  const history = cs.core.utilities.HistoryMemo.DefaultHistoryMemo;
  const isThis = (item: { id?: string } | { id?: string }[]) =>
    (Array.isArray(item) ? item : [item]).some((memo) => memo.id === uid);
  let undone = false;
  while (history.undoIf(isThis)) undone = true;
  if (undone) discardRedo(history);
  else if (annotation) cs.tools.annotation.state.removeAnnotation(uid);
  renderAll();
  syncMeasurements();
  return true;
}

/**
 * Drops the steps Ctrl+Y would redo, as a new change does. Only called right
 * after undoing a half-drawn measurement's own steps: before them there was
 * nothing to redo, and redoing them would bring the half measurement back.
 * Cornerstone has no method for this, so its counter is set directly.
 */
function discardRedo(history: object): void {
  (history as { redoAvailable: number }).redoAvailable = 0;
}

const paneOrActive = (pane?: number) => pane ?? useViewerStore.getState().activePane;

export interface PaneCapture {
  /** With the pane's text overlay (patient, study, window) drawn on. */
  withDetails?: boolean;
  /** Only this part of the pane (CSS pixels from its viewport's corner). */
  region?: CaptureRegion;
}

/**
 * The image a pane shows, captured as for the clipboard: with its
 * measurements, without the text overlay unless `withDetails`, cropped to
 * `region` if given. Null when the pane shows no image or MPR is open
 * (reformatted planes are not captured).
 */
export function capturePaneImage(pane?: number, { withDetails = false, region }: PaneCapture = {}): Promise<Blob> | null {
  if (isMprOpen()) return null;
  const index = paneOrActive(pane);
  const controller = controllers.get(index);
  if (!controller || !isPaneReady(index)) return null;
  // The overlay is drawn beside the viewport element, in the same box (ViewportPane).
  const overlay = withDetails
    ? controller.element.parentElement?.querySelector<HTMLElement>('[data-testid="viewport-overlay"]')
    : null;
  return captureViewportImage(controller.element, { overlay, region });
}

/** Copies the image a pane shows (with its measurements, without the text overlay) to the clipboard. */
export function copyPaneImage(pane?: number): void {
  const index = paneOrActive(pane);
  const controller = controllers.get(index);
  if (!controller || !isPaneReady(index)) return;
  void copyImageToClipboard(controller.element);
}

export function toggleInvert(pane?: number): void {
  if (isMprOpen()) return mprToggleInvert();
  const index = paneOrActive(pane);
  const controller = controllers.get(index);
  if (!controller || !isPaneReady(index)) return;
  controller.toggleInvert();
  useViewerStore.getState().updateView(controller.getViewState(), index);
}

/** Rotate menu and its keys: rotates, flips or restores a pane's image. Not offered in MPR. */
export function transformView(action: TransformAction, pane?: number): void {
  if (isMprOpen()) return;
  const index = paneOrActive(pane);
  const controller = controllers.get(index);
  if (!controller || !isPaneReady(index)) return;
  controller.applyTransform(action);
  useViewerStore.getState().updateView(controller.getViewState(), index);
}

export function resetView(pane?: number): void {
  if (isMprOpen()) return mprReset();
  const index = paneOrActive(pane);
  const controller = controllers.get(index);
  if (!controller || !isPaneReady(index)) return;
  controller.reset();
  useViewerStore.getState().updateView(controller.getViewState(), index);
}

/** Moves to an image of a pane's series, clamped to its bounds. */
export function goToImage(index: number, pane?: number): void {
  if (isMprOpen()) return mprGoToSlice(index);
  const paneIndex = paneOrActive(pane);
  const state = useViewerStore.getState();
  const series = selectPaneSeries(state, paneIndex);
  const current = state.panes[paneIndex];
  if (!series || !current || series.instanceIds.length === 0) return;
  const target = Math.min(Math.max(0, index), series.instanceIds.length - 1);
  if (target !== current.imageIndex) state.setCurrentImageIndex(target, paneIndex);
}

/** Shows or hides the cine controls (hiding stops playback), when the active pane's series can play. */
export function toggleCineBar(): void {
  const state = useViewerStore.getState();
  if (state.isCineOpen) state.setCineOpen(false);
  else if (selectCanCine(state)) state.setCineOpen(true);
}

/** Plays or pauses cine, opening the controls if needed. */
export function toggleCine(): void {
  const state = useViewerStore.getState();
  if (state.isCinePlaying) state.setCinePlaying(false);
  else if (selectCanCine(state)) state.setCinePlaying(true);
}

/** One cine frame: the next image of the active pane (or `delta` away), wrapping round at either end. */
export function cineStep(delta = 1): void {
  if (isMprOpen()) return;
  const state = useViewerStore.getState();
  const paneIndex = state.activePane;
  const count = selectPaneSeries(state, paneIndex)?.instanceIds.length ?? 0;
  const current = state.panes[paneIndex];
  if (count < 2 || !current) return;
  state.setCurrentImageIndex((((current.imageIndex + delta) % count) + count) % count, paneIndex);
}

export function stepImage(delta: number, pane?: number): void {
  if (isMprOpen()) return mprStep(delta);
  const paneIndex = paneOrActive(pane);
  goToImage((useViewerStore.getState().panes[paneIndex]?.imageIndex ?? 0) + delta, paneIndex);
}
