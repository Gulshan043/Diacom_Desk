/**
 * Which Cornerstone tool listens to which input. Pure data, no Cornerstone
 * imports, so the rules can be unit tested.
 *
 * The left (primary) button belongs to the tool chosen in the toolbar, and
 * exactly one tool holds it. The other inputs follow the usual radiology
 * workstation conventions and do not change with the toolbar:
 * wheel scrolls slices, middle-drag pans, right-drag zooms. Stack Scroll can
 * also take the left button, so dragging up or down moves through the slices.
 *
 * Measurement tools without a binding stay passive, not disabled: their
 * annotations keep rendering and their handles can still be dragged.
 * The Eraser only acts on the left button: a click deletes the measurements
 * under the pointer.
 */

export type ManipulationTool = 'WindowLevel' | 'Zoom' | 'Pan' | 'StackScroll';
export type MeasurementTool = 'Length' | 'Angle' | 'EllipticalROI' | 'Probe';
/** Tools that change measurements rather than draw them. */
export type EditTool = 'Eraser';

/** Tools that can own the left mouse button. */
export type PrimaryTool = ManipulationTool | MeasurementTool | EditTool;

/** Every Cornerstone tool registered on the viewport. */
export type ViewportToolName = PrimaryTool;

export type InputBinding = 'Primary' | 'Secondary' | 'Auxiliary' | 'Wheel';

export const MANIPULATION_TOOLS: readonly ManipulationTool[] = ['WindowLevel', 'Pan', 'StackScroll', 'Zoom'];
export const MEASUREMENT_TOOLS: readonly MeasurementTool[] = ['Length', 'Angle', 'EllipticalROI', 'Probe'];
export const EDIT_TOOLS: readonly EditTool[] = ['Eraser'];
export const PRIMARY_TOOLS: readonly PrimaryTool[] = [...MANIPULATION_TOOLS, ...MEASUREMENT_TOOLS, ...EDIT_TOOLS];
export const VIEWPORT_TOOLS: readonly ViewportToolName[] = PRIMARY_TOOLS;
export const DEFAULT_PRIMARY_TOOL: PrimaryTool = 'WindowLevel';

const FIXED_BINDINGS: Record<ViewportToolName, InputBinding[]> = {
  WindowLevel: [],
  Zoom: ['Secondary'],
  Pan: ['Auxiliary'],
  Length: [],
  Angle: [],
  EllipticalROI: [],
  Probe: [],
  StackScroll: ['Wheel'],
  Eraser: [],
};

export function isPrimaryTool(value: string): value is PrimaryTool {
  return (PRIMARY_TOOLS as readonly string[]).includes(value);
}

export function isMeasurementTool(value: string): value is MeasurementTool {
  return (MEASUREMENT_TOOLS as readonly string[]).includes(value);
}

/**
 * The tool that gets the left button when `requested` is chosen in the
 * toolbar or by its key. Choosing the active tool again turns it off and
 * hands the button back to Window/Level, which itself always stays on.
 */
export function nextPrimaryTool(current: PrimaryTool, requested: PrimaryTool): PrimaryTool {
  return requested === current ? DEFAULT_PRIMARY_TOOL : requested;
}

/** The complete binding set for every tool when `primary` owns the left button. */
export function planToolBindings(primary: PrimaryTool): Record<ViewportToolName, InputBinding[]> {
  const plan = {} as Record<ViewportToolName, InputBinding[]>;
  for (const tool of VIEWPORT_TOOLS) {
    plan[tool] = tool === primary ? ['Primary', ...FIXED_BINDINGS[tool]] : [...FIXED_BINDINGS[tool]];
  }
  return plan;
}
