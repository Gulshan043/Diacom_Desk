/**
 * Values of the measurements the app computes itself from the points drawn.
 * Cornerstone draws them with its own tools (see measurementTools.ts); these
 * functions give the text shown on the image and in the measurements list.
 * Pure: points are Cornerstone world coordinates, which are millimetres on
 * images with a pixel spacing and pixels otherwise.
 *
 * - Flatfoot (3 points, lateral foot view): the lowest point of the calcaneus,
 *   of the talonavicular joint, then of the first metatarsal head (sesamoid).
 *   Arch angle at the middle point (normal about 125° to 130°, flatter above)
 *   and arch height: the middle point's distance from the line between the
 *   other two.
 * - CTR, cardiothoracic ratio (two lines): the heart's widest width, then the
 *   chest's widest inner width. Their ratio (normal below 0.5 on a PA film).
 * - Goniometry (two lines): the angle between them, and its supplement.
 * - TT-TG (two lines, axial knee): the posterior condylar line, then from the
 *   deepest point of the trochlear groove (TG) to the tibial tuberosity (TT).
 *   The distance is measured along the condylar line, i.e. between the
 *   perpendiculars to it through TG and TT (normal below about 15 to 20 mm).
 * - Vertebra angle (a line along an end plate): its tilt from the image's
 *   horizontal (its rows), 0° to 90°.
 * - Ruler (a line): its length; drawn with tick marks.
 * - Polyline (points joined by lines): its total length.
 */

export type DerivedTool = 'Flatfoot' | 'CTR' | 'Goniometry' | 'TTTG' | 'VertebraAngle' | 'Ruler' | 'Polyline';

export const DERIVED_TOOLS: readonly DerivedTool[] = [
  'Flatfoot',
  'CTR',
  'Goniometry',
  'TTTG',
  'VertebraAngle',
  'Ruler',
  'Polyline',
];

export function isDerivedTool(tool: string): tool is DerivedTool {
  return (DERIVED_TOOLS as readonly string[]).includes(tool);
}

/** Points each derived measurement needs before it has a value. */
export const DERIVED_POINTS: Record<DerivedTool, number> = {
  Flatfoot: 3,
  CTR: 4,
  Goniometry: 4,
  TTTG: 4,
  VertebraAngle: 2,
  Ruler: 2,
  Polyline: 2,
};

export type Point = readonly number[];

/** The image's directions in world space, and the unit of world distances on it. */
export interface ImageGeometry {
  /** Unit vector along the image rows (left to right on the unrotated image). */
  row: Point;
  /** Unit vector along the image columns (top to bottom). */
  column: Point;
  /** 'mm' when the image has a pixel spacing; otherwise Cornerstone measures in pixels. */
  unit: 'mm' | 'px';
}

/** For an image without orientation or spacing: axial-like axes, in pixels. */
export const UNKNOWN_GEOMETRY: ImageGeometry = { row: [1, 0, 0], column: [0, 1, 0], unit: 'px' };

const sub = (a: Point, b: Point) => [0, 1, 2].map((i) => (a[i] ?? 0) - (b[i] ?? 0));
const dot = (a: Point, b: Point) => [0, 1, 2].reduce((sum, i) => sum + (a[i] ?? 0) * (b[i] ?? 0), 0);
const norm = (a: Point) => Math.sqrt(dot(a, a));
const cross = (a: Point, b: Point) => [
  (a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0),
  (a[2] ?? 0) * (b[0] ?? 0) - (a[0] ?? 0) * (b[2] ?? 0),
  (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0),
];
const degrees = (radians: number) => (radians * 180) / Math.PI;
/** Angle between two vectors, 0° to 180°. */
const angleBetween = (a: Point, b: Point) =>
  degrees(Math.acos(Math.min(1, Math.max(-1, dot(a, b) / (norm(a) * norm(b))))));

const decimal = (value: number, digits = 1) =>
  value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Length of a path through the points. */
export function pathLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    if (a && b) total += norm(sub(b, a));
  }
  return total;
}

/**
 * The text lines of a derived measurement, the first being its headline
 * value; null while it does not have all its points (or they coincide).
 */
export function derivedTextLines(tool: DerivedTool, points: readonly Point[], geometry: ImageGeometry): string[] | null {
  if (points.length < DERIVED_POINTS[tool]) return null;
  const { unit } = geometry;
  const [p0, p1, p2, p3] = points as [Point, Point, Point, Point];
  const length = (value: number) => `${decimal(value)} ${unit}`;
  const valid = (...values: number[]) => values.every(Number.isFinite);

  switch (tool) {
    case 'Flatfoot': {
      const base = sub(p2, p0);
      const angle = angleBetween(sub(p0, p1), sub(p2, p1));
      const height = norm(cross(base, sub(p1, p0))) / norm(base);
      return valid(angle, height) ? [`Arch angle ${decimal(angle)}°`, `Arch height ${length(height)}`] : null;
    }
    case 'CTR': {
      const heart = norm(sub(p1, p0));
      const thorax = norm(sub(p3, p2));
      const ratio = heart / thorax;
      return valid(ratio) && thorax > 0
        ? [`CTR ${decimal(ratio, 2)} (${Math.round(ratio * 100)}%)`, `Heart ${length(heart)}`, `Thorax ${length(thorax)}`]
        : null;
    }
    case 'Goniometry': {
      const angle = angleBetween(sub(p1, p0), sub(p3, p2));
      return valid(angle) ? [`${decimal(angle)}° (${decimal(180 - angle)}°)`] : null;
    }
    case 'TTTG': {
      const reference = sub(p1, p0);
      const distance = Math.abs(dot(sub(p3, p2), reference)) / norm(reference);
      return valid(distance) ? [`TT-TG ${length(distance)}`] : null;
    }
    case 'VertebraAngle': {
      const line = sub(p1, p0);
      const tilt = degrees(Math.atan2(Math.abs(dot(line, geometry.column)), Math.abs(dot(line, geometry.row))));
      return valid(tilt) && norm(line) > 0 ? [`Tilt ${decimal(tilt)}°`] : null;
    }
    case 'Ruler':
      return [length(norm(sub(p1, p0)))];
    case 'Polyline':
      return [length(pathLength(points))];
  }
}

/**
 * Tick marks along a ruler from `start` to `end`: their distances from the
 * start, in world units. Every 10 units (1 cm on calibrated images) is a
 * major tick, every 5 a minor one; `minorStep` drops ticks that would crowd.
 */
export function rulerTicks(length: number, minorStep = 5): { at: number; major: boolean }[] {
  const ticks: { at: number; major: boolean }[] = [];
  if (!(length > 0) || length / minorStep > 1000) return ticks;
  for (let at = 0; at <= length + 1e-6; at += minorStep) {
    ticks.push({ at, major: Math.round(at) % 10 === 0 });
  }
  return ticks;
}
