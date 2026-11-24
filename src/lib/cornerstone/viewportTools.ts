import type { Types as ToolTypes } from '@cornerstonejs/tools';
import { requireCornerstone } from './imageIds';
import { mprCrosshairsTool } from './mprCrosshairs';
import {
  DEFAULT_PRIMARY_TOOL,
  MODE_TOOLS,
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

/** Zoom limits, relative to the fitted image (1 = 100%). */
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 3;

/** Registers the tool classes with Cornerstone. addTool is idempotent. */
function registerTools(): void {
  const { tools } = requireCornerstone();
  for (const ToolClass of [
    tools.WindowLevelTool,
    tools.ZoomTool,
    tools.PanTool,
    tools.StackScrollTool,
    tools.LengthTool,
    tools.AngleTool,
    tools.EllipticalROITool,
    pointerTool(),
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
