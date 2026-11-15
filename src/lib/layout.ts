/**
 * Viewport layouts: how many image panes the viewer shows, and which series
 * each new pane starts with. Pure data, so the rules can be unit tested.
 */

export interface GridLayout {
  rows: number;
  cols: number;
}

/** The custom layout grid offers up to this many rows and columns. */
export const MAX_LAYOUT_ROWS = 4;
export const MAX_LAYOUT_COLS = 4;

/** Drag type of a series card dropped on a pane. */
export const SERIES_DRAG_TYPE = 'application/x-dicom-desk-series';

export const SINGLE_LAYOUT: GridLayout = { rows: 1, cols: 1 };

/** One-click layouts offered under the custom grid. */
export const PRESET_LAYOUTS: readonly GridLayout[] = [
  { rows: 1, cols: 1 },
  { rows: 1, cols: 2 },
  { rows: 1, cols: 3 },
  { rows: 2, cols: 2 },
  { rows: 2, cols: 3 },
];

export function paneCount(layout: GridLayout): number {
  return layout.rows * layout.cols;
}

export function layoutLabel(layout: GridLayout): string {
  return `${layout.rows}×${layout.cols}`;
}

export function sameLayout(a: GridLayout, b: GridLayout): boolean {
  return a.rows === b.rows && a.cols === b.cols;
}

/** Rounds to whole rows and columns within the supported range. */
export function clampLayout(layout: GridLayout): GridLayout {
  const clamp = (value: number, max: number) => Math.min(Math.max(1, Math.round(value) || 1), max);
  return { rows: clamp(layout.rows, MAX_LAYOUT_ROWS), cols: clamp(layout.cols, MAX_LAYOUT_COLS) };
}

/**
 * The series each pane shows after a layout change to `count` panes. Panes
 * that remain keep their series; new panes take the study's series that are
 * not on screen yet, in study order, and stay empty once those run out.
 */
export function assignSeriesToPanes(
  current: readonly (string | null)[],
  studySeries: readonly string[],
  count: number,
): (string | null)[] {
  const kept = current.slice(0, count);
  const shown = new Set(kept.filter((uid): uid is string => uid !== null));
  const unseen = studySeries.filter((uid) => !shown.has(uid));
  const result: (string | null)[] = [];
  for (let i = 0; i < count; i++) {
    result.push(i < kept.length ? (kept[i] ?? null) : (unseen.shift() ?? null));
  }
  return result;
}

/**
 * Frame colour of each pane. A series card in the side panel takes the
 * colour of the pane showing it, so the two can be matched at a glance.
 */
export const PANE_COLORS: readonly string[] = [
  '#5fb0e0', // the accent
  '#f0a24b',
  '#b18cf0',
  '#58bf8b',
  '#ef7fb5',
  '#e3cf5a',
  '#5ccfc4',
  '#e5756c',
];

export function paneColor(index: number): string {
  return PANE_COLORS[index % PANE_COLORS.length] as string;
}
