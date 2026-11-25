import type { RenderingEngine, Types } from '@cornerstonejs/core';
import { planeOrientation } from '@/lib/dicom/mpr';
import { applyTransformAction, quarterTurn, type ImageTransform, type TransformAction } from '@/lib/viewTransform';
import type { Orientation, Vec3 } from '@/types/dicom';
import { requireCornerstone } from './imageIds';
import { enableViewportTouch } from './touch';

/** How many following images to try when the requested one cannot be decoded. */
const MAX_FALLBACK_ATTEMPTS = 10;

let engineSequence = 0;

export interface DisplayResult {
  /** Index of the image actually shown. */
  index: number;
  /** Images before it that failed to decode. */
  skipped: number;
}

export interface WindowLevel {
  windowWidth: number;
  windowCenter: number;
}

/** Presentation state of the viewport, read back from Cornerstone. */
export interface ViewState {
  windowLevel: WindowLevel | null;
  /** 1 = image fitted to the viewport. */
  zoom: number;
  inverted: boolean;
  /** Rotation and flips (Rotate menu). */
  transform: ImageTransform;
  /**
   * Patient directions of the screen's right and down (row and column
   * cosines, as in Image Orientation (Patient)), from the camera, so the
   * edge labels follow rotation and flips. Null when the camera does not
   * carry them (CPU rendering).
   */
  screenOrientation: Orientation | null;
}

export type ViewChange =
  | { kind: 'image'; index: number; view: ViewState }
  | { kind: 'view'; view: ViewState };

/** Thrown when no image of the requested range could be displayed. */
export class ImageDisplayError extends Error {
  constructor(message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'ImageDisplayError';
  }
}

/**
 * The one Cornerstone rendering engine behind every pane of the viewer. A
 * single engine shares one WebGL context between all viewports; an engine
 * per pane would run into the browser's limit on WebGL contexts.
 */
export class ViewerEngine {
  readonly engine: RenderingEngine;
  private frame = 0;
  /** Viewports enabled on this engine; destroyed with it if still open. */
  readonly controllers = new Set<StackViewportController>();
  destroyed = false;

  private constructor(engine: RenderingEngine) {
    this.engine = engine;
  }

  static create(): ViewerEngine {
    const { core } = requireCornerstone();
    return new ViewerEngine(new core.RenderingEngine(`dicom-desk-${++engineSequence}`));
  }

  get id(): string {
    return this.engine.id;
  }

  /**
   * Re-measures every viewport on the next frame (coalesced). Each image is
   * refitted to its new size and keeps the zoom and pan the user gave it:
   * keeping the camera as-is instead would crop an image whose pane got
   * narrower (e.g. after switching from one pane to three).
   */
  requestResize(): void {
    if (this.frame || this.destroyed) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.destroyed) return;
      const restore = [...this.controllers].map((controller) => controller.saveZoomAndPan());
      this.engine.resize(true, false);
      for (const apply of restore) apply();
      this.engine.render();
    });
  }

  /**
   * Disables every viewport, then destroys the engine. React may run the
   * grid's cleanup before its panes', so the panes are released here first.
   */
  destroy(): void {
    if (this.destroyed) return;
    for (const controller of [...this.controllers]) controller.destroy();
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.engine.destroy();
  }
}

/**
 * One stack viewport of the shared engine, bound to a pane's DOM element.
 * Framework-agnostic: React only creates and destroys it.
 *
 * Changing series reuses the viewport (setStack); destroy() disables it.
 * Concurrent requests are versioned so a slow load can never overwrite a
 * newer selection.
 */
export class StackViewportController {
  private readonly viewer: ViewerEngine;
  /** The element Cornerstone renders into (also read to copy the image). */
  readonly element: HTMLDivElement;
  readonly viewportId: string;
  private requestVersion = 0;
  private destroyed = false;
  private readonly releaseTouch: () => void;
  /** Identifies the stack currently set on the viewport. */
  stackKey: string | null = null;
  isLoading = false;

  private constructor(viewer: ViewerEngine, viewportId: string, element: HTMLDivElement) {
    this.viewer = viewer;
    this.viewportId = viewportId;
    this.element = element;
    this.releaseTouch = enableViewportTouch(element, { viewportId, renderingEngineId: viewer.id });
  }

  static create(viewer: ViewerEngine, viewportId: string, element: HTMLDivElement): StackViewportController {
    const { core } = requireCornerstone();
    const controller = new StackViewportController(viewer, viewportId, element);
    viewer.engine.enableElement({
      viewportId,
      // enableElement is typed against the ViewportType enum (ViewportTypes
      // holds the same string values but is not accepted by the type).
      type: core.Enums.ViewportType.STACK,
      element,
      defaultOptions: { background: [0, 0, 0] },
    });
    viewer.controllers.add(controller);
    return controller;
  }

  get renderingEngineId(): string {
    return this.viewer.id;
  }

  private get engine(): RenderingEngine {
    return this.viewer.engine;
  }

  private get viewport(): Types.IStackViewport {
    return this.engine.getViewport<Types.IStackViewport>(this.viewportId);
  }

  /** Current window/level, zoom, inversion, rotation and flips, as Cornerstone reports them. */
  getViewState(): ViewState {
    const viewport = this.viewport;
    return {
      windowLevel: this.getWindowLevel(),
      zoom: viewport.getZoom(),
      inverted: viewport.getProperties().invert ?? false,
      transform: this.getTransform(),
      screenOrientation: this.getScreenOrientation(),
    };
  }

  private getTransform(): ImageTransform {
    const { rotation = 0, flipHorizontal = false, flipVertical = false } = this.viewport.getViewPresentation();
    return { rotation: quarterTurn(rotation), flipHorizontal, flipVertical };
  }

  private getScreenOrientation(): Orientation | null {
    // CPU rendering rotates and flips the canvas, not the camera.
    if (requireCornerstone().core.getShouldUseCPURendering()) return null;
    const { viewUp, viewPlaneNormal } = this.viewport.getCamera();
    return viewUp && viewPlaneNormal ? planeOrientation(viewUp as Vec3, viewPlaneNormal as Vec3) : null;
  }

  /** Rotates, flips or restores the image (zoom, pan and window/level are kept). */
  applyTransform(action: TransformAction): void {
    const viewport = this.viewport;
    const current = this.getTransform();
    const next = applyTransformAction(current, action);
    // Flips first, then the angle: Cornerstone mirrors about the screen's axes
    // and measures the angle from the mirrored image, so a flip alone must not
    // re-send the old angle (that would turn the image as well).
    // Flips go through setCamera, which mirrors only when the state differs.
    // Not setViewPresentation: it passes `false` on to flip(), which ignores
    // it, so a flip could never be undone.
    if (next.flipHorizontal !== current.flipHorizontal) viewport.setCamera({ flipHorizontal: next.flipHorizontal });
    if (next.flipVertical !== current.flipVertical) viewport.setCamera({ flipVertical: next.flipVertical });
    if (action === 'rotateRight' || action === 'rotateLeft' || action === 'clear') {
      viewport.setViewPresentation({ rotation: next.rotation });
    }
    viewport.render();
  }

  /**
   * Ends any measurement being drawn (e.g. an angle waiting for its third
   * point). Returns the affected annotation's UID, if any.
   */
  cancelActiveDrawing(): string | undefined {
    return requireCornerstone().tools.cancelActiveManipulations(this.element);
  }

  /** Redraws the viewport, e.g. after annotations were removed or selected. */
  render(): void {
    if (!this.destroyed && !this.viewer.destroyed) this.viewport.render();
  }

  toggleInvert(): void {
    const viewport = this.viewport;
    viewport.setProperties({ invert: !(viewport.getProperties().invert ?? false) });
    viewport.render();
  }

  /** Restores the image's default window/level, inversion, zoom, pan, rotation and flips. */
  reset(): void {
    const viewport = this.viewport;
    viewport.resetProperties();
    viewport.resetCamera();
    viewport.render();
  }

  /**
   * Reports slice changes (wheel scrolling, navigation) and presentation
   * changes (window/level, zoom, pan, invert). Camera events fire on every
   * mouse move, so notifications are coalesced to one per animation frame.
   */
  onViewChange(listener: (change: ViewChange) => void): () => void {
    const { Events } = requireCornerstone().core.Enums;
    let frame = 0;
    let pendingIndex: number | null = null;

    const flush = () => {
      frame = 0;
      if (this.destroyed) return;
      const view = this.getViewState();
      if (pendingIndex !== null) {
        const index = pendingIndex;
        pendingIndex = null;
        listener({ kind: 'image', index, view });
      } else {
        listener({ kind: 'view', view });
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const onNewImage = (event: Event) => {
      const detail = (event as CustomEvent<{ imageIdIndex: number }>).detail;
      pendingIndex = detail.imageIdIndex;
      schedule();
    };

    this.element.addEventListener(Events.STACK_NEW_IMAGE, onNewImage);
    this.element.addEventListener(Events.VOI_MODIFIED, schedule);
    this.element.addEventListener(Events.CAMERA_MODIFIED, schedule);
    return () => {
      cancelAnimationFrame(frame);
      this.element.removeEventListener(Events.STACK_NEW_IMAGE, onNewImage);
      this.element.removeEventListener(Events.VOI_MODIFIED, schedule);
      this.element.removeEventListener(Events.CAMERA_MODIFIED, schedule);
    };
  }

  get currentIndex(): number {
    return this.viewport.getCurrentImageIdIndex();
  }

  /**
   * Shows `imageIds` starting at `startIndex`. If that image cannot be
   * decoded, the following images are tried so the first valid one is shown.
   * Resolves with null when a newer request superseded this one.
   */
  async showStack(stackKey: string, imageIds: string[], startIndex: number): Promise<DisplayResult | null> {
    const result = await this.load(stackKey, imageIds, startIndex, async (index) => {
      await this.viewport.setStack(imageIds, index);
    });
    if (result) {
      // Load the whole series in the background, nearest images first, so
      // scrolling does not wait on decoding. Idempotent.
      requireCornerstone().tools.utilities.stackPrefetch.enable(this.element);
    }
    return result;
  }

  /** Moves to another image of the current stack. */
  async showIndex(index: number): Promise<DisplayResult | null> {
    const stackKey = this.stackKey;
    if (stackKey === null) return null;
    return this.load(stackKey, this.viewport.getImageIds(), index, async (i) => {
      await this.viewport.setImageIdIndex(i);
    });
  }

  private async load(
    stackKey: string,
    imageIds: readonly string[],
    startIndex: number,
    display: (index: number) => Promise<void>,
  ): Promise<DisplayResult | null> {
    const { cache } = requireCornerstone().core;
    const version = ++this.requestVersion;
    const isCurrent = () => version === this.requestVersion && !this.destroyed;
    this.isLoading = true;
    let lastError: unknown = null;
    const end = Math.min(imageIds.length, startIndex + MAX_FALLBACK_ATTEMPTS);
    try {
      for (let index = Math.max(0, startIndex); index < end; index++) {
        try {
          await display(index);
          if (!isCurrent()) return null;
          // On the GPU path a failed load does not reject: Cornerstone reports
          // it as an IMAGE_LOAD_ERROR event and resolves anyway. An image that
          // was really displayed is in the cache.
          const imageId = imageIds[index] as string;
          if (!cache.getImage(imageId)) throw new Error(`Image ${imageId} could not be loaded.`);
          this.stackKey = stackKey;
          return { index, skipped: index - startIndex };
        } catch (error) {
          if (!isCurrent()) return null;
          lastError = error;
        }
      }
    } finally {
      if (isCurrent()) this.isLoading = false;
    }
    this.stackKey = stackKey;
    throw new ImageDisplayError('No image in this range could be decoded.', lastError);
  }

  /** The window/level currently applied, in modality (e.g. Hounsfield) units. */
  getWindowLevel(): WindowLevel | null {
    const range = this.viewport.getProperties().voiRange;
    if (!range) return null;
    return requireCornerstone().core.utilities.windowLevel.toWindowLevel(range.lower, range.upper);
  }

  /**
   * Captures the zoom (relative to the fitted image) and pan, and returns a
   * function that applies them again after the camera was refitted.
   */
  saveZoomAndPan(): () => void {
    if (this.destroyed || !this.stackKey) return () => undefined;
    const viewport = this.viewport;
    const zoom = viewport.getZoom();
    const pan = viewport.getPan();
    return () => {
      if (this.destroyed) return;
      viewport.setZoom(zoom);
      viewport.setPan(pan);
    };
  }

  /** Call when the element's size changes. Keeps zoom and pan. */
  resize(): void {
    if (!this.destroyed) this.viewer.requestResize();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.viewer.controllers.delete(this);
    this.releaseTouch();
    requireCornerstone().tools.utilities.stackPrefetch.disable(this.element);
    this.engine.disableElement(this.viewportId);
  }
}
