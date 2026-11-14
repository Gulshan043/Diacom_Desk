import type { Types as ToolTypes } from '@cornerstonejs/tools';
import { requireCornerstone } from './imageIds';
import {
  DEFAULT_PRIMARY_TOOL,
  VIEWPORT_TOOLS,
  isPrimaryTool,
  planToolBindings,
  type InputBinding,
  type PrimaryTool,
} from './toolPlan';

let toolGroupSequence = 0;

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
  ]) {
    tools.addTool(ToolClass);
  }
}

/**
 * A Cornerstone tool group bound to one viewport. Applies binding plans from
 * toolPlan.ts and reports the primary tool Cornerstone actually has active.
 */
export class ViewportTools {
  private readonly group: ToolTypes.IToolGroup;
  private readonly id: string;

  private constructor(id: string, group: ToolTypes.IToolGroup) {
    this.id = id;
    this.group = group;
  }

  static create(renderingEngineId: string, viewportId: string): ViewportTools {
    const { tools } = requireCornerstone();
    registerTools();
    const id = `dicom-desk-tools-${++toolGroupSequence}`;
    const group = tools.ToolGroupManager.createToolGroup(id);
    if (!group) throw new Error(`Could not create tool group ${id}.`);
    for (const name of VIEWPORT_TOOLS) group.addTool(name);
    group.addViewport(viewportId, renderingEngineId);
    const instance = new ViewportTools(id, group);
    instance.setPrimaryTool(DEFAULT_PRIMARY_TOOL);
    return instance;
  }

  /**
   * Makes `tool` the left-button tool and re-applies every binding exactly.
   * Bindings are cleared first because setToolActive merges with old ones.
   * Returns the primary tool Cornerstone reports afterwards.
   */
  setPrimaryTool(tool: PrimaryTool): PrimaryTool {
    const { MouseBindings } = requireCornerstone().tools.Enums;
    const toMouse: Record<InputBinding, number> = {
      Primary: MouseBindings.Primary,
      Secondary: MouseBindings.Secondary,
      Auxiliary: MouseBindings.Auxiliary,
      Wheel: MouseBindings.Wheel,
    };
    const plan = planToolBindings(tool);
    for (const name of VIEWPORT_TOOLS) {
      this.group.setToolPassive(name, { removeAllBindings: true });
    }
    for (const name of VIEWPORT_TOOLS) {
      const bindings = plan[name];
      if (bindings.length > 0) {
        this.group.setToolActive(name, { bindings: bindings.map((b) => ({ mouseButton: toMouse[b] })) });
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
    requireCornerstone().tools.ToolGroupManager.destroyToolGroup(this.id);
  }
}
