import type { Types as ToolTypes } from '@cornerstonejs/tools';
import { requireCornerstone } from './imageIds';
import { applyMeasurementStyle, showMeasurementHandles } from './measurementStyle';
import { measurementToolSetup, oneUndoStepPerShape, showOpenSplineStats, showRulerTicks } from './measurementTools';
import { mprCrosshairsTool } from './mprCrosshairs';
import {
  DEFAULT_PRIMARY_TOOL,
  MODE_TOOLS,
  isMeasurementTool,
  isPrimaryTool,
  planToolBindings,
  type InputBinding,
  type PrimaryTool,
  type ToolMode,
} from './toolPlan';

/** Crosshairs settings for an MPR tool group: the colour of each viewport's reference line. */
export interface CrosshairsOptions {
  lineColor: (viewportId: string) => string;
}

let toolGroupSequence = 0;

/** Outlines drawn point by point: each is made one undo step (see oneUndoStepPerShape). */
const CLICK_DRAWN_SHAPES = new Set<string>(['SplineROI', 'Polyline', 'ClosedPolygon', 'Flexpoly', 'LivewireContour']);

interface ProbeStats {
  index?: number[];
  value?: unknown;
  modalityUnit?: unknown;
}

interface TargetImage {
  dimensions?: number[];
  voxelManager?: { getAtIJK: (i: number, j: number, k: number) => unknown };
}

let pointerToolClass: typeof import('@cornerstonejs/tools').ProbeTool | null = null;

/**
 * Cornerstone's ProbeTool (registered under the same name, "Probe") with a
 * fix for stacks: it replaces k with the image's position in the stack and
 * then reads that slice from the single 2D image, so every image but the
 * first has no value. Here the value is read from the displayed image.
 */
function pointerTool(): typeof import('@cornerstonejs/tools').ProbeTool {
  if (pointerToolClass) return pointerToolClass;
  const { ProbeTool } = requireCornerstone().tools;
  class PointerTool extends ProbeTool {
    override _calculateCachedStats(...args: Parameters<InstanceType<typeof ProbeTool>['_calculateCachedStats']>) {
      const stats = super._calculateCachedStats(...args) as Record<string, ProbeStats | undefined>;
      for (const [targetId, entry] of Object.entries(stats)) {
        // Points outside the image have no unit and no value; leave them be.
        const [i, j] = entry?.index ?? [];
        if (!entry || i === undefined || j === undefined || entry.value !== undefined || !('modalityUnit' in entry)) {
          continue;
        }
        const image = (this as unknown as { getTargetImageData(id: string): TargetImage | null }).getTargetImageData(
          targetId,
        );
        if (image?.voxelManager && (image.dimensions?.[2] ?? 1) === 1) {
          entry.value = image.voxelManager.getAtIJK(i, j, 0);
        }
      }
      return stats;
    }
  }
  pointerToolClass = PointerTool;
  return PointerTool;
}

let cobbAngleToolClass: typeof import('@cornerstonejs/tools').CobbAngleTool | null = null;

/**
 * Cornerstone's CobbAngleTool (registered under the same name, "CobbAngle"),
 * as one undo step. Cornerstone records a step as each of its two lines
 * starts, so Ctrl+Z took two presses (the second did nothing visible) and
 * redoing both added the angle twice. Here the first line's step stays open
 * until the second line is drawn, so the angle is one step.
 */
function cobbAngleTool(): typeof import('@cornerstonejs/tools').CobbAngleTool {
  if (cobbAngleToolClass) return cobbAngleToolClass;
  const { CobbAngleTool } = requireCornerstone().tools;
  class OneStepCobbAngleTool extends CobbAngleTool {
    override doneEditMemo(): void {
      // Between the lines: the first is drawn, the second not yet started.
      const points = this.editData?.annotation.data.handles?.points?.length ?? 0;
      if (this.angleStartedNotYetCompleted && points < 4) return;
      super.doneEditMemo();
    }
  }
  cobbAngleToolClass = OneStepCobbAngleTool;
  return OneStepCobbAngleTool;
}

/** Magnify lens: how much larger than the image on screen, and its diameter in CSS pixels. */
const LENS_ZOOM = 3;
const LENS_MIN = 120;
const LENS_MAX = 240;
/** Lens diameter as a share of the pane's shorter side, so it never covers a small pane. */
const LENS_SHARE = 0.45;

let magnifyToolClass: typeof import('@cornerstonejs/tools').MagnifyTool | null = null;

/**
 * Cornerstone's MagnifyTool (registered under the same name, "Magnify"):
 * holding the left button shows a round lens (styled in globals.css) that
 * follows the pointer, rendered from the image's own pixels, so it is sharp.
 * Two fixes:
 * - On a pane without an image it throws; here the press is ignored instead.
 * - Its `magnifySize` scales the pane's camera onto the lens, so the real
 *   magnification shrank as panes grew. Here the lens size and factor are
 *   set on each press, for LENS_ZOOM times the image as displayed.
 */
function magnifyTool(): typeof import('@cornerstonejs/tools').MagnifyTool {
  if (magnifyToolClass) return magnifyToolClass;
  const { core, tools } = requireCornerstone();
  class LensTool extends tools.MagnifyTool {
    constructor(...args: ConstructorParameters<typeof tools.MagnifyTool>) {
      super(...args);
      const start = this.preMouseDownCallback;
      // Cornerstone's touch start calls this property too, so touch is covered.
      this.preMouseDownCallback = (evt) => {
        const { element } = evt.detail;
        const viewport = core.getEnabledElement(element)?.viewport;
        if (!(viewport instanceof core.StackViewport) || !viewport.getCurrentImageId()) return false;
        const shorter = Math.min(element.clientWidth, element.clientHeight);
        const side = Math.round(Math.min(LENS_MAX, Math.max(LENS_MIN, shorter * LENS_SHARE)));
        this.configuration.magnifyWidth = side;
        this.configuration.magnifyHeight = side;
        this.configuration.magnifySize = (LENS_ZOOM * element.clientHeight) / side;
        return start(evt);
      };
    }
  }
  magnifyToolClass = LensTool;
  return LensTool;
}

let stackScrollToolClass: typeof import('@cornerstonejs/tools').StackScrollTool | null = null;

/**
 * Cornerstone's StackScrollTool (registered under the same name,
 * "StackScroll"), ignoring the wheel and drags on a stack pane without images
 * (an empty pane, or a series still loading): Cornerstone throws "Stack
 * Viewport has no images" for each step there.
 */
function stackScrollTool(): typeof import('@cornerstonejs/tools').StackScrollTool {
  if (stackScrollToolClass) return stackScrollToolClass;
  const { core, tools } = requireCornerstone();
  const hasNoImages = (element: HTMLDivElement) => {
    const viewport = core.getEnabledElement(element)?.viewport;
    return !viewport || (viewport instanceof core.StackViewport && viewport.getImageIds().length === 0);
  };
  class ImageScrollTool extends tools.StackScrollTool {
    override mouseWheelCallback(evt: Parameters<InstanceType<typeof tools.StackScrollTool>['mouseWheelCallback']>[0]): void {
      if (!hasNoImages(evt.detail.element)) super.mouseWheelCallback(evt);
    }
    // Mouse and touch drags both come through here.
    override _dragCallback(evt: Parameters<InstanceType<typeof tools.StackScrollTool>['_dragCallback']>[0]): void {
      if (!hasNoImages(evt.detail.element)) super._dragCallback(evt);
    }
  }
  stackScrollToolClass = ImageScrollTool;
  return ImageScrollTool;
}

/** Zoom limits, relative to the fitted image (1 = 100%). */
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 3;

/** Registers the tool classes and the measurements' style with Cornerstone. Both are idempotent. */
function registerTools(): void {
  const { tools } = requireCornerstone();
  // Every measurement looks the same: orange, cyan handles, navy values box (see measurementStyle.ts).
  applyMeasurementStyle();
  for (const ToolClass of [
    tools.WindowLevelTool,
    tools.ZoomTool,
    tools.PanTool,
    // Registered as "StackScroll": does nothing on a pane without images.
    stackScrollTool(),
    // Registered as "Magnify": a lens while the left button is held (stack panes only).
    magnifyTool(),
    tools.LengthTool,
    tools.AngleTool,
    // The Measurement menu's tools: two lines and the angle between them
    // (registered as "CobbAngle", one undo step), and the long axis with the
    // widest width across it.
    cobbAngleTool(),
    tools.BidirectionalTool,
    // Area and pixel statistics inside an ellipse, a rectangle or a circle.
    tools.EllipticalROITool,
    tools.RectangleROITool,
    tools.CircleROITool,
    // Outlines: freehand, through clicked points (splines), or snapping to edges (livewire).
    tools.PlanarFreehandROITool,
    tools.SplineROITool,
    tools.LivewireContourTool,
    // Height Difference: the vertical distance between two points.
    tools.HeightTool,
    // Registered as "Label": text without an arrow (Text).
    tools.LabelTool,
    pointerTool(),
    // Registered as "ArrowAnnotate": an arrow with a text label (Annotate).
    tools.ArrowAnnotateTool,
    // Registered as "Eraser": a click deletes the measurements near the pointer.
    tools.EraserTool,
    // Registered as "Crosshairs": short reference lines with a centre mark (see mprCrosshairs.ts).
    mprCrosshairsTool(),
  ]) {
    tools.addTool(ToolClass);
  }
}

/**
 * A Cornerstone tool group shared by every pane of a mode (the stack panes,
 * or the three MPR planes), so one toolbar choice applies to all of them. Applies binding plans from toolPlan.ts and reports
 * the primary tool Cornerstone actually has active.
 */
export class ViewportTools {
  private readonly group: ToolTypes.IToolGroup;
  private readonly id: string;
  readonly mode: ToolMode;
  private destroyed = false;

  private constructor(id: string, group: ToolTypes.IToolGroup, mode: ToolMode) {
    this.id = id;
    this.group = group;
    this.mode = mode;
  }

  static create(mode: ToolMode = 'stack', crosshairs?: CrosshairsOptions): ViewportTools {
    const { tools } = requireCornerstone();
    registerTools();
    const id = `dicom-desk-${mode}-tools-${++toolGroupSequence}`;
    const group = tools.ToolGroupManager.createToolGroup(id);
    if (!group) throw new Error(`Could not create tool group ${id}.`);
    for (const name of MODE_TOOLS[mode]) {
      if (name === 'Crosshairs') {
        group.addTool(name, {
          getReferenceLineColor: crosshairs?.lineColor ?? (() => 'rgb(95, 176, 224)'),
          // Lines can be dragged to move a plane and rotated for oblique planes; no slab controls.
          getReferenceLineControllable: () => true,
          getReferenceLineDraggableRotatable: () => true,
          getReferenceLineSlabThicknessControlsOn: () => false,
        });
      } else if (name === 'Zoom') {
        // 10% to 300% of the fitted size, zooming about the centre so the image stays centred.
        group.addTool(name, { zoomToCenter: true, minZoomScale: MIN_ZOOM, maxZoomScale: MAX_ZOOM });
      } else if (isMeasurementTool(name)) {
        // Some are another Cornerstone tool under their own name (see measurementTools.ts).
        const { parent, configuration } = measurementToolSetup(name);
        if (parent) group.addToolInstance(name, parent, configuration);
        else group.addTool(name, configuration);
        const instance: unknown = group.getToolInstance(name);
        if (instance instanceof tools.AnnotationTool) {
          if (name === 'Ruler') showRulerTicks(instance);
          if (name === 'Polyline') showOpenSplineStats(instance);
          if (CLICK_DRAWN_SHAPES.has(name)) oneUndoStepPerShape(instance);
          showMeasurementHandles(instance);
        }
      } else {
        group.addTool(name);
      }
    }
    const instance = new ViewportTools(id, group, mode);
    instance.setPrimaryTool(DEFAULT_PRIMARY_TOOL);
    return instance;
  }

  addViewport(viewportId: string, renderingEngineId: string): void {
    if (!this.destroyed) this.group.addViewport(viewportId, renderingEngineId);
  }

  removeViewport(viewportId: string, renderingEngineId: string): void {
    if (!this.destroyed) this.group.removeViewports(renderingEngineId, viewportId);
  }

  /**
   * Makes `tool` the left-button tool and re-applies every binding exactly.
   * Bindings are cleared first because setToolActive merges with old ones.
   * Returns the primary tool Cornerstone reports afterwards.
   */
  setPrimaryTool(tool: PrimaryTool): PrimaryTool {
    const { MouseBindings } = requireCornerstone().tools.Enums;
    const toBinding: Record<InputBinding, { mouseButton: number } | { numTouchPoints: number }> = {
      Primary: { mouseButton: MouseBindings.Primary },
      Secondary: { mouseButton: MouseBindings.Secondary },
      Auxiliary: { mouseButton: MouseBindings.Auxiliary },
      Wheel: { mouseButton: MouseBindings.Wheel },
      // ZoomTool pinches with two touch points (its pinchToZoom default).
      TwoFingers: { numTouchPoints: 2 },
      ThreeFingers: { numTouchPoints: 3 },
    };
    const plan = planToolBindings(tool, this.mode);
    for (const name of MODE_TOOLS[this.mode]) {
      this.group.setToolPassive(name, { removeAllBindings: true });
    }
    for (const name of MODE_TOOLS[this.mode]) {
      const bindings = plan[name] ?? [];
      if (bindings.length > 0) {
        this.group.setToolActive(name, { bindings: bindings.map((b) => toBinding[b]) });
      }
    }
    return this.primaryTool;
  }

  /**
   * Closes the undo step a tool keeps open while it draws or edits. Call it
   * after cancelling a drawing: Cornerstone's cancel leaves the step open, so
   * the tool's next measurement would not get an undo step of its own.
   */
  endPendingEdits(): void {
    if (this.destroyed) return;
    for (const name of MODE_TOOLS[this.mode]) {
      const tool = this.group.getToolInstance(name) as { doneEditMemo?: () => void } | undefined;
      tool?.doneEditMemo?.();
    }
  }

  /** The tool Cornerstone has on the left button, read back from the tool group. */
  get primaryTool(): PrimaryTool {
    const active = this.group.getActivePrimaryMouseButtonTool();
    return active && isPrimaryTool(active) ? active : DEFAULT_PRIMARY_TOOL;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    requireCornerstone().tools.ToolGroupManager.destroyToolGroup(this.id);
  }
}
