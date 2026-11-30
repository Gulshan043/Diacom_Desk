import type { PrimaryTool, ToolMode } from '@/lib/cornerstone/toolPlan';
import { TRANSFORM_ACTIONS, type TransformAction } from '@/lib/viewTransform';

export type ViewerCommand =
  | { type: 'tool'; tool: PrimaryTool }
  | { type: 'transform'; action: TransformAction }
  | { type: 'invert' }
  | { type: 'reset' }
  | { type: 'mpr' }
  | { type: 'cine' }
  | { type: 'deleteSelected' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'step'; delta: number }
  | { type: 'first' }
  | { type: 'last' };

export interface KeyInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

/** Slices moved by Page Up / Page Down. */
export const PAGE_STEP = 10;

const KEYS: Record<string, ViewerCommand> = {
  w: { type: 'tool', tool: 'WindowLevel' },
  z: { type: 'tool', tool: 'Zoom' },
  p: { type: 'tool', tool: 'Pan' },
  s: { type: 'tool', tool: 'StackScroll' },
  g: { type: 'tool', tool: 'Magnify' },
  l: { type: 'tool', tool: 'Length' },
  a: { type: 'tool', tool: 'Angle' },
  c: { type: 'tool', tool: 'CobbAngle' },
  e: { type: 'tool', tool: 'EllipticalROI' },
  u: { type: 'tool', tool: 'RectangleROI' },
  h: { type: 'tool', tool: 'Probe' },
  t: { type: 'tool', tool: 'ArrowAnnotate' },
  x: { type: 'tool', tool: 'Eraser' },
  m: { type: 'mpr' },
  ' ': { type: 'cine' },
  i: { type: 'invert' },
  r: { type: 'reset' },
  Delete: { type: 'deleteSelected' },
  Backspace: { type: 'deleteSelected' },
  ArrowUp: { type: 'step', delta: -1 },
  ArrowDown: { type: 'step', delta: 1 },
  PageUp: { type: 'step', delta: -PAGE_STEP },
  PageDown: { type: 'step', delta: PAGE_STEP },
  Home: { type: 'first' },
  End: { type: 'last' },
};

/**
 * Keys that mean something else while MPR is open. C is Cobb Angle on the
 * panes and Crosshairs in MPR: each tool only exists in its own mode.
 */
const MPR_KEYS: Record<string, ViewerCommand> = {
  c: { type: 'tool', tool: 'Crosshairs' },
};

/** Rotate menu keys: Ctrl (or Cmd) with an arrow key. */
const TRANSFORM_KEYS: Partial<Record<string, TransformAction>> = Object.fromEntries(
  TRANSFORM_ACTIONS.flatMap(({ action, arrowKey }) => (arrowKey ? [[arrowKey, action]] : [])),
);

/**
 * Viewer keyboard shortcuts. Combinations with Ctrl, Cmd or Alt are left to
 * the browser, except Ctrl/Cmd with an arrow key for the Rotate menu, and
 * Ctrl/Cmd+Z (undo) and Ctrl+Y or Ctrl/Cmd+Shift+Z (redo) for measurements.
 * Arrow Down / Page Down move forward, matching the mouse wheel.
 * `mode` is whether the panes or MPR are shown.
 */
export function commandForKey(input: KeyInput, mode: ToolMode = 'stack'): ViewerCommand | null {
  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;
  if ((input.ctrlKey || input.metaKey) && !input.altKey) {
    if (key === 'z') return { type: input.shiftKey ? 'redo' : 'undo' };
    if (key === 'y' && !input.shiftKey) return { type: 'redo' };
    if (input.shiftKey) return null;
    const action = TRANSFORM_KEYS[input.key];
    return action ? { type: 'transform', action } : null;
  }
  if (input.ctrlKey || input.metaKey || input.altKey) return null;
  return (mode === 'mpr' ? MPR_KEYS[key] : undefined) ?? KEYS[key] ?? null;
}

/** Human-readable key for tooltips. Most measurement tools have no key. */
export const SHORTCUT_LABELS: Partial<Record<PrimaryTool, string>> & Record<'invert' | 'reset' | 'mpr' | 'cine', string> = {
  WindowLevel: 'W',
  Zoom: 'Z',
  Pan: 'P',
  StackScroll: 'S',
  Magnify: 'G',
  Length: 'L',
  Angle: 'A',
  CobbAngle: 'C',
  EllipticalROI: 'E',
  RectangleROI: 'U',
  Probe: 'H',
  ArrowAnnotate: 'T',
  Eraser: 'X',
  Crosshairs: 'C',
  mpr: 'M',
  cine: 'Space',
  invert: 'I',
  reset: 'R',
};
