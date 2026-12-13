/**
 * Which Cornerstone tool listens to which input. Pure data, no Cornerstone
 * imports, so the rules can be unit tested.
 *
 * The left (primary) button belongs to the tool chosen in the toolbar, and
 * exactly one tool holds it. The other inputs follow the usual radiology
 * workstation conventions and do not change with the toolbar:
 * wheel scrolls slices, middle-drag pans, right-drag zooms. Stack Scroll has
 * the left button to begin with, so dragging up or down (or a finger) moves
 * through the slices; Window/Level takes it when chosen.
 *
 * Touch screens: one finger is the left button (Cornerstone treats a
 * one-finger touch as the primary binding), so every tool works by touch.
 * Two fingers pinch to zoom and three fingers drag to pan, whatever tool is
 * selected, like right- and middle-drag with a mouse.
 *
 * Measurement tools without a binding stay passive, not disabled: their
 * annotations keep rendering and their handles can still be dragged.
 * The Eraser only acts on the left button: a click deletes the measurements
 * under the pointer. Magnify also has only the left button: holding it shows
 * a lens that follows the pointer.
 *
 * MPR panes get their own tool group with a smaller set: the manipulation
 * tools plus Crosshairs. There is no measuring and no Magnify there, since
 * Cornerstone's lens only renders original slices. Without the left button,
 * Crosshairs stays passive, which keeps its reference lines drawn.
 */

export type ManipulationTool = 'WindowLevel' | 'Zoom' | 'Pan' | 'StackScroll';
/** Tools that only look at the image: a magnifying lens on the original slices. */
export type InspectTool = 'Magnify';
/**
 * Cornerstone tool names. Some are another Cornerstone tool under a name of
 * their own, with other settings or values (see measurementTools.ts).
 */
export type MeasurementTool =
  | 'Length'
  | 'Angle'
  | 'CobbAngle'
  | 'Bidirectional'
  | 'EllipticalROI'
  | 'RectangleROI'
  | 'CircleROI'
  | 'Probe'
  | 'ArrowAnnotate'
  // Freehand ROI
  | 'PlanarFreehandROI'
  | 'SplineROI'
  // Livewire tool
  | 'LivewireContour'
  // Height Difference
  | 'Height'
  // Text
  | 'Label'
  | 'Pencil'
  | 'Polyline'
  | 'Flatfoot'
  | 'CTR'
  | 'Goniometry'
  | 'VertebraAngle'
  | 'TTTG'
  | 'Ruler'
  | 'ClosedPolygon'
  | 'Flexpoly';
/** Tools that change measurements rather than draw them. */
export type EditTool = 'Eraser';
/** Tools that only exist in MPR. */
export type MprTool = 'Crosshairs';

/** Tools that can own the left mouse button. */
export type PrimaryTool = ManipulationTool | InspectTool | MeasurementTool | EditTool | MprTool;

/** Every Cornerstone tool registered on a viewport. */
export type ViewportToolName = PrimaryTool;

/** Stack panes, or the three reformatted planes of MPR. */
export type ToolMode = 'stack' | 'mpr';

/** Mouse buttons and the wheel, plus touches by number of fingers. */
export type InputBinding = 'Primary' | 'Secondary' | 'Auxiliary' | 'Wheel' | 'TwoFingers' | 'ThreeFingers';

export const MANIPULATION_TOOLS: readonly ManipulationTool[] = ['WindowLevel', 'Pan', 'StackScroll', 'Zoom'];
export const MEASUREMENT_TOOLS: readonly MeasurementTool[] = [
  'Length',
  'Angle',
  'CobbAngle',
  'Bidirectional',
  'EllipticalROI',
  'RectangleROI',
  'CircleROI',
  'Probe',
  'ArrowAnnotate',
  'PlanarFreehandROI',
  'SplineROI',
  'LivewireContour',
  'Height',
  'Label',
  'Pencil',
  'Polyline',
  'Flatfoot',
  'CTR',
  'Goniometry',
  'VertebraAngle',
  'TTTG',
  'Ruler',
  'ClosedPolygon',
  'Flexpoly',
];
export const INSPECT_TOOLS: readonly InspectTool[] = ['Magnify'];
export const EDIT_TOOLS: readonly EditTool[] = ['Eraser'];
export const MPR_ONLY_TOOLS: readonly MprTool[] = ['Crosshairs'];
export const PRIMARY_TOOLS: readonly PrimaryTool[] = [
  ...MANIPULATION_TOOLS,
  ...INSPECT_TOOLS,
  ...MEASUREMENT_TOOLS,
  ...EDIT_TOOLS,
  ...MPR_ONLY_TOOLS,
];

/** The tools registered in each mode's tool group. */
export const MODE_TOOLS: Record<ToolMode, readonly ViewportToolName[]> = {
  stack: [...MANIPULATION_TOOLS, ...INSPECT_TOOLS, ...MEASUREMENT_TOOLS, ...EDIT_TOOLS],
  mpr: [...MANIPULATION_TOOLS, ...MPR_ONLY_TOOLS],
};
/** The tool on the left button to begin with, and when another is turned off. */
export const DEFAULT_PRIMARY_TOOL: PrimaryTool = 'StackScroll';

/** Inputs a tool keeps whichever tool has the left button; the others have none. */
const FIXED_BINDINGS: Partial<Record<ViewportToolName, InputBinding[]>> = {
  Zoom: ['Secondary', 'TwoFingers'],
  Pan: ['Auxiliary', 'ThreeFingers'],
  StackScroll: ['Wheel'],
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
 * hands the button back to Stack Scroll, which itself always stays on.
 */
export function nextPrimaryTool(current: PrimaryTool, requested: PrimaryTool): PrimaryTool {
  return requested === current ? DEFAULT_PRIMARY_TOOL : requested;
}

/** Whether `tool` can be used in `mode` (measurements and Magnify are not available in MPR). */
export function isToolAvailable(tool: PrimaryTool, mode: ToolMode): boolean {
  return MODE_TOOLS[mode].includes(tool);
}

/** The tool that takes the left button in `mode` when `requested` is wanted: itself, or Stack Scroll. */
export function primaryToolFor(requested: PrimaryTool, mode: ToolMode): PrimaryTool {
  return isToolAvailable(requested, mode) ? requested : DEFAULT_PRIMARY_TOOL;
}

/**
 * The complete binding set for every tool of `mode` when `primary` owns the
 * left button. A tool the mode lacks hands the button to Stack Scroll.
 */
export function planToolBindings(
  primary: PrimaryTool,
  mode: ToolMode = 'stack',
): Partial<Record<ViewportToolName, InputBinding[]>> {
  const owner = primaryToolFor(primary, mode);
  const plan: Partial<Record<ViewportToolName, InputBinding[]>> = {};
  for (const tool of MODE_TOOLS[mode]) {
    const fixed = FIXED_BINDINGS[tool] ?? [];
    plan[tool] = tool === owner ? ['Primary', ...fixed] : [...fixed];
  }
  return plan;
}
