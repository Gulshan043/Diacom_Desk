import type { RenderingEngine, Types } from '@cornerstonejs/core';
import { MPR_PLANES, planeOrientation } from '@/lib/dicom/mpr';
import { NO_TRANSFORM } from '@/lib/viewTransform';
import type { Orientation, Vec3 } from '@/types/dicom';
import { requireCornerstone } from './imageIds';
import { enableViewportTouch } from './touch';
import type { ViewState, WindowLevel } from './stackViewport';

/** What one plane shows, read back from Cornerstone. */
export interface MprPlaneReport {
  sliceIndex: number;
  sliceCount: number;
  view: ViewState;
  orientation: Orientation | null;
}

let sessionSequence = 0;
let volumeSequence = 0;

/**
 * Builds a volume from the images of a series that are already decoded in
 * Cornerstone's image cache (loading any that are not), without reading the
 * files again. Every slice must decode: a gap would distort the volume.
 * Resolves with the volume id; release it with releaseMprVolume.
 */
export async function createMprVolume(
  imageIds: readonly string[],
  onProgress: (loaded: number, total: number) => void,
  isCancelled: () => boolean,
): Promise<string> {
  const { core } = requireCornerstone();
  const total = imageIds.length;
  let loaded = 0;
  let next = 0;
  onProgress(0, total);

  // A few decodes at a time: most images are usually cached already.
  const worker = async () => {
    while (next < imageIds.length && !isCancelled()) {
      const imageId = imageIds[next++] as string;
      try {
        if (!core.cache.getImage(imageId)) await core.imageLoader.loadAndCacheImage(imageId);
      } catch {
        // Counted below: the image is not in the cache.
      }
      onProgress(++loaded, total);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (isCancelled()) throw new MprCancelled();

  const missing = imageIds.filter((imageId) => !core.cache.getImage(imageId)).length;
  if (missing > 0) {
    throw new Error(
      `${missing} of ${total} images could not be decoded. MPR needs every slice, so this series cannot be reconstructed.`,
    );
  }

  const volumeId = `dicomdesk-mpr:${++volumeSequence}`;
  await core.volumeLoader.createAndCacheVolumeFromImages(volumeId, [...imageIds]);
  return volumeId;
}

/** Frees a volume made by createMprVolume. The slice images stay cached for the stack view. */
export function releaseMprVolume(volumeId: string): void {
  const { core } = requireCornerstone();
  if (core.cache.getVolume(volumeId)) core.cache.removeVolumeLoadObject(volumeId);
}

/** Thrown by createMprVolume when it was cancelled. */
export class MprCancelled extends Error {
  constructor() {
    super('MPR loading was cancelled.');
    this.name = 'MprCancelled';
  }
}

/**
 * The three orthographic viewports of MPR (axial, sagittal, coronal) on their
 * own rendering engine, showing one volume. Window/level and inversion are
 * kept the same in all three by a VOI synchronizer. Framework-agnostic: React
 * creates it with the three pane elements and destroys it on unmount.
 */
export class MprSession {
  readonly engine: RenderingEngine;
  readonly viewportIds: readonly string[];
  private readonly elements: readonly HTMLDivElement[];

  /** The element a plane renders into (read to copy its image). */
  elementOf(plane: number): HTMLDivElement | undefined {
    return this.elements[plane];
  }
  private readonly synchronizerId: string;
  private resizeFrame = 0;
  private destroyed = false;
  private readonly releaseTouch: (() => void)[];

  private constructor(engine: RenderingEngine, viewportIds: string[], elements: HTMLDivElement[], synchronizerId: string) {
    this.engine = engine;
    this.viewportIds = viewportIds;
    this.elements = elements;
    this.synchronizerId = synchronizerId;
    this.releaseTouch = elements.map((element, i) =>
      enableViewportTouch(element, { viewportId: viewportIds[i] as string, renderingEngineId: engine.id }),
    );
  }

  /** `elements` = the axial, sagittal and coronal pane elements, in that order. */
  static create(elements: HTMLDivElement[]): MprSession {
    const { core, tools } = requireCornerstone();
    const n = ++sessionSequence;
    const engine = new core.RenderingEngine(`dicom-desk-mpr-${n}`);
    const axis = core.Enums.OrientationAxis;
    const orientations = { axial: axis.AXIAL, sagittal: axis.SAGITTAL, coronal: axis.CORONAL } as const;
    const viewportIds = MPR_PLANES.map((plane) => `mpr-${n}-${plane}`);
    engine.setViewports(
      MPR_PLANES.map((plane, i) => ({
        viewportId: viewportIds[i] as string,
        type: core.Enums.ViewportType.ORTHOGRAPHIC,
        element: elements[i] as HTMLDivElement,
        defaultOptions: { orientation: orientations[plane], background: [0, 0, 0] as Types.Point3 },
      })),
    );

    // Window/level and invert applied in one plane apply to all three.
    const synchronizerId = `dicom-desk-mpr-voi-${n}`;
    const synchronizer = tools.synchronizers.createVOISynchronizer(synchronizerId, {
      syncInvertState: true,
      syncColormap: false,
    });
    for (const viewportId of viewportIds) synchronizer.add({ renderingEngineId: engine.id, viewportId });

    // A copy: the caller's array may be a React ref list that is cleared on unmount, before cleanup runs.
    return new MprSession(engine, viewportIds, [...elements], synchronizerId);
  }

  get renderingEngineId(): string {
    return this.engine.id;
  }

  private viewport(plane: number): Types.IVolumeViewport {
    return this.engine.getViewport(this.viewportIds[plane] as string) as Types.IVolumeViewport;
  }

  /** Shows the volume in all three planes, each centred on its middle slice. */
  async setVolume(volumeId: string): Promise<void> {
    const { core } = requireCornerstone();
    await core.setVolumesForViewports(this.engine, [{ volumeId }], [...this.viewportIds]);
    if (!this.destroyed) this.engine.render();
  }

  /** Slice position, presentation and orientation of one plane. */
  report(plane: number): MprPlaneReport {
    const viewport = this.viewport(plane);
    const camera = viewport.getCamera();
    const properties = viewport.getProperties() ?? {};
    const range = properties.voiRange;
    const windowLevel: WindowLevel | null = range
      ? requireCornerstone().core.utilities.windowLevel.toWindowLevel(range.lower, range.upper)
      : null;
    const orientation =
      camera.viewUp && camera.viewPlaneNormal
        ? planeOrientation(camera.viewUp as unknown as Vec3, camera.viewPlaneNormal as unknown as Vec3)
        : null;
    return {
      sliceIndex: viewport.getSliceIndex(),
      sliceCount: viewport.getNumberOfSlices(),
      // The Rotate menu is not offered in MPR; its planes are oriented by the camera alone.
      view: {
        windowLevel,
        zoom: viewport.getZoom(),
        inverted: properties.invert ?? false,
        transform: NO_TRANSFORM,
        screenOrientation: orientation,
      },
      orientation,
    };
  }

  /**
   * Reports slice changes (scrolling, crosshairs) and presentation changes
   * per plane, coalesced to one report per plane per animation frame.
   */
  onChange(listener: (plane: number, report: MprPlaneReport) => void): () => void {
    const { Events } = requireCornerstone().core.Enums;
    const names = [Events.VOLUME_NEW_IMAGE, Events.VOI_MODIFIED, Events.CAMERA_MODIFIED];
    const frames = new Map<number, number>();
    const handlers = this.elements.map((element, plane) => {
      const handler = () => {
        if (frames.has(plane)) return;
        frames.set(
          plane,
          requestAnimationFrame(() => {
            frames.delete(plane);
            if (!this.destroyed) listener(plane, this.report(plane));
          }),
        );
      };
      for (const name of names) element.addEventListener(name, handler);
      return handler;
    });
    return () => {
      for (const frame of frames.values()) cancelAnimationFrame(frame);
      this.elements.forEach((element, plane) => {
        for (const name of names) element.removeEventListener(name, handlers[plane] as EventListener);
      });
    };
  }

  /** Moves a plane to a slice (0-based), clamped by Cornerstone. */
  jumpToSlice(plane: number, index: number): void {
    const element = this.elements[plane];
    if (element && !this.destroyed) void requireCornerstone().core.utilities.jumpToSlice(element, { imageIndex: index });
  }

  /** Inverts all three planes (the synchronizer would also mirror it). */
  toggleInvert(): void {
    const inverted = !(this.viewport(0).getProperties()?.invert ?? false);
    for (let plane = 0; plane < this.viewportIds.length; plane++) {
      this.viewport(plane).setProperties({ invert: inverted });
    }
    this.engine.render();
  }

  /** Default window/level, no inversion, and every plane back to its centre, unrotated. */
  reset(): void {
    for (let plane = 0; plane < this.viewportIds.length; plane++) {
      const viewport = this.viewport(plane);
      viewport.resetProperties();
      viewport.resetCamera();
    }
    this.engine.render();
  }

  /** Call when a pane's size changes; coalesced to one resize per frame. */
  resize(): void {
    if (this.resizeFrame || this.destroyed) return;
    this.resizeFrame = requestAnimationFrame(() => {
      this.resizeFrame = 0;
      if (!this.destroyed) this.engine.resize(true, true);
    });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.resizeFrame);
    for (const release of this.releaseTouch) release();
    requireCornerstone().tools.SynchronizerManager.destroySynchronizer(this.synchronizerId);
    this.engine.destroy();
  }
}
