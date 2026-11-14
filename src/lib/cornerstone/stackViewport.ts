import type { RenderingEngine, Types } from '@cornerstonejs/core';
import { requireCornerstone } from './imageIds';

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
 * Owns one Cornerstone rendering engine with a single stack viewport bound
 * to a DOM element. Framework-agnostic: React only creates and destroys it.
 *
 * Changing series reuses the engine and viewport (setStack); only destroy()
 * releases the WebGL resources. Concurrent requests are versioned so a slow
 * load can never overwrite a newer selection.
 */
export class StackViewportController {
  private readonly engine: RenderingEngine;
  private readonly element: HTMLDivElement;
  readonly viewportId = 'stack';
  private requestVersion = 0;
  private destroyed = false;
  /** Identifies the stack currently set on the viewport. */
  stackKey: string | null = null;
  isLoading = false;

  private constructor(engine: RenderingEngine, element: HTMLDivElement) {
    this.engine = engine;
    this.element = element;
  }

  static create(element: HTMLDivElement): StackViewportController {
    const { core } = requireCornerstone();
    const engine = new core.RenderingEngine(`dicom-desk-${++engineSequence}`);
    const controller = new StackViewportController(engine, element);
    engine.enableElement({
      viewportId: controller.viewportId,
      // enableElement is typed against the ViewportType enum (ViewportTypes
      // holds the same string values but is not accepted by the type).
      type: core.Enums.ViewportType.STACK,
      element,
      defaultOptions: { background: [0, 0, 0] },
    });
    return controller;
  }

  get renderingEngineId(): string {
    return this.engine.id;
  }

  private get viewport(): Types.IStackViewport {
    return this.engine.getViewport<Types.IStackViewport>(this.viewportId);
  }

  /** Current window/level, zoom and inversion, as Cornerstone reports them. */
  getViewState(): ViewState {
    const viewport = this.viewport;
    return {
      windowLevel: this.getWindowLevel(),
      zoom: viewport.getZoom(),
      inverted: viewport.getProperties().invert ?? false,
    };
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
    if (!this.destroyed) this.viewport.render();
  }

  toggleInvert(): void {
    const viewport = this.viewport;
    viewport.setProperties({ invert: !(viewport.getProperties().invert ?? false) });
    viewport.render();
  }

  /** Restores the image's default window/level, inversion, zoom and pan. */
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
      // Load neighbouring slices in the background (more in the scroll
      // direction) so scrolling does not wait on decoding. Idempotent.
      requireCornerstone().tools.utilities.stackContextPrefetch.enable(this.element);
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

  /** Call when the element's size changes. Keeps zoom and pan. */
  resize(): void {
    if (!this.destroyed) this.engine.resize(true, true);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    requireCornerstone().tools.utilities.stackContextPrefetch.disable(this.element);
    this.engine.destroy();
  }
}
