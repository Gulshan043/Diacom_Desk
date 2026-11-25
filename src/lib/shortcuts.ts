import type { PrimaryTool } from '@/lib/cornerstone/toolPlan';

export type ViewerCommand =
  | { type: 'tool'; tool: PrimaryTool }
  | { type: 'invert' }
  | { type: 'reset' }
  | { type: 'mpr' }
  | { type: 'cine' }
  | { type: 'deleteSelected' }
  | { type: 'step'; delta: number }
  | { type: 'first' }
  | { type: 'last' };

export interface KeyInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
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
  e: { type: 'tool', tool: 'EllipticalROI' },
  h: { type: 'tool', tool: 'Probe' },
  t: { type: 'tool', tool: 'ArrowAnnotate' },
  x: { type: 'tool', tool: 'Eraser' },
  c: { type: 'tool', tool: 'Crosshairs' },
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
 * Viewer keyboard shortcuts. Combinations with Ctrl, Cmd or Alt are left to
 * the browser. Arrow Down / Page Down move forward, matching the mouse wheel.
 */
export function commandForKey(input: KeyInput): ViewerCommand | null {
  if (input.ctrlKey || input.metaKey || input.altKey) return null;
  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;
  return KEYS[key] ?? null;
}

/** Human-readable key for tooltips. */
export const SHORTCUT_LABELS: Record<PrimaryTool | 'invert' | 'reset' | 'mpr' | 'cine', string> = {
  WindowLevel: 'W',
  Zoom: 'Z',
  Pan: 'P',
  StackScroll: 'S',
  Magnify: 'G',
  Length: 'L',
  Angle: 'A',
  EllipticalROI: 'E',
  Probe: 'H',
  ArrowAnnotate: 'T',
  Eraser: 'X',
  Crosshairs: 'C',
  mpr: 'M',
  cine: 'Space',
  invert: 'I',
  reset: 'R',
};
