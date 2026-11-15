import { fileIdForImageId, imageIdForFile } from '@/lib/cornerstone/imageIds';
import { getCornerstone } from '@/lib/cornerstone/initCornerstone';
import { summarizeAnnotation, type AnnotationLike } from '@/lib/cornerstone/measurements';
import type { StackViewportController } from '@/lib/cornerstone/stackViewport';
import { nextPrimaryTool, type PrimaryTool } from '@/lib/cornerstone/toolPlan';
import type { ViewportTools } from '@/lib/cornerstone/viewportTools';
import { selectSelectedSeries, useViewerStore, type ImageMeasurement } from '@/store/viewerStore';

/**
 * Connects UI commands (toolbar, keyboard) to the mounted viewport. After each
 * command the result is read back from Cornerstone and written to the store,
 * so the toolbar always reflects Cornerstone's actual state.
 */
interface AttachedViewer {
  controller: StackViewportController;
  tools: ViewportTools;
}

let attached: AttachedViewer | null = null;

/** Called by the viewer when its viewport is ready. Returns the detach function. */
export function attachViewer(controller: StackViewportController, tools: ViewportTools): () => void {
  const viewer = { controller, tools };
  attached = viewer;
  const store = useViewerStore.getState();
  store.setActiveTool(tools.setPrimaryTool(store.activeTool));

  const unsubscribe = controller.onViewChange((change) => {
    const { syncDisplayedImage, updateView, currentImageIndex } = useViewerStore.getState();
    if (change.kind === 'image' && change.index !== currentImageIndex) {
      syncDisplayedImage(change.index, change.view);
    } else {
      updateView(change.view);
    }
  });
  const unsubscribeMeasurements = subscribeToMeasurements();
  syncMeasurements();

  return () => {
    unsubscribe();
    unsubscribeMeasurements();
    if (attached === viewer) attached = null;
  };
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
    const measurement = summarizeAnnotation(annotation, selected.has(annotation.annotationUID ?? ''));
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
  attached?.controller.render();
  syncMeasurements();
}

export function deleteMeasurements(uids: readonly string[]): void {
  const cs = getCornerstone();
  if (!cs || uids.length === 0) return;
  for (const uid of uids) cs.tools.annotation.state.removeAnnotation(uid);
  attached?.controller.render();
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
  const imageId = imageIdForFile(instance.fileId);
  deleteMeasurements(
    useViewerStore
      .getState()
      .measurements.filter((m) => m.imageId === imageId)
      .map((m) => m.uid),
  );
}

function isViewerReady(): boolean {
  return attached !== null && useViewerStore.getState().viewport.status === 'ready';
}

export function selectTool(tool: PrimaryTool): void {
  const { setActiveTool } = useViewerStore.getState();
  if (attached) abandonActiveDrawing(attached.controller);
  // Without a viewport the choice is remembered and applied on attach.
  setActiveTool(attached ? attached.tools.setPrimaryTool(tool) : tool);
}

/** Toolbar and keyboard: selects `tool`, or turns it off if it is already active. */
export function toggleTool(tool: PrimaryTool): void {
  selectTool(nextPrimaryTool(useViewerStore.getState().activeTool, tool));
}

/**
 * Switching tools mid-drawing would leave the half-drawn annotation waiting
 * for input, and later clicks would complete it unexpectedly. Cornerstone's
 * cancel keeps the annotation; an angle without its third point means
 * nothing, so it is removed.
 */
function abandonActiveDrawing(controller: StackViewportController): void {
  const cs = getCornerstone();
  const uid = controller.cancelActiveDrawing();
  if (!cs || !uid) return;
  const annotation = cs.tools.annotation.state.getAnnotation(uid);
  if (annotation?.metadata?.toolName === 'Angle' && (annotation.data.handles?.points?.length ?? 0) < 3) {
    deleteMeasurements([uid]);
  }
}

export function toggleInvert(): void {
  if (!isViewerReady() || !attached) return;
  attached.controller.toggleInvert();
  useViewerStore.getState().updateView(attached.controller.getViewState());
}

export function resetView(): void {
  if (!isViewerReady() || !attached) return;
  attached.controller.reset();
  useViewerStore.getState().updateView(attached.controller.getViewState());
}

/** Moves to an image of the selected series, clamped to its bounds. */
export function goToImage(index: number): void {
  const state = useViewerStore.getState();
  const series = selectSelectedSeries(state);
  if (!series || series.instanceIds.length === 0) return;
  const target = Math.min(Math.max(0, index), series.instanceIds.length - 1);
  if (target !== state.currentImageIndex) state.setCurrentImageIndex(target);
}

export function stepImage(delta: number): void {
  goToImage(useViewerStore.getState().currentImageIndex + delta);
}
