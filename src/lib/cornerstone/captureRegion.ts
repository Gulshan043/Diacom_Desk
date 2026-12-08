/**
 * The part of a pane's image to capture as a key image: a rectangle dragged
 * over it, or an outline drawn around something. Points are in CSS pixels
 * from the viewport's top-left corner. Pure.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CaptureRegion =
  /** A rectangle between two corners, dragged from `from` to `to`. */
  | { kind: 'rect'; from: Point; to: Point }
  /** A closed outline through `points`. */
  | { kind: 'outline'; points: Point[] };

/** A region smaller than this, in CSS pixels, either way, was a click rather than a choice. */
export const MIN_REGION_SIZE = 8;

/** The smallest box holding the points (empty at the origin for none). */
export function boundsOf(points: readonly Point[]): Box {
  if (points.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** The region's outline: a rectangle's four corners, or the drawn points. */
export function regionOutline(region: CaptureRegion): Point[] {
  if (region.kind === 'outline') return region.points;
  const { x, y, width, height } = boundsOf([region.from, region.to]);
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

/** Whether a region encloses something: at least MIN_REGION_SIZE both ways, and an outline at least a triangle. */
export function isUsableRegion(region: CaptureRegion): boolean {
  const outline = regionOutline(region);
  const { width, height } = boundsOf(outline);
  return outline.length >= 3 && width >= MIN_REGION_SIZE && height >= MIN_REGION_SIZE;
}

/**
 * The region in an image's pixels: each point moved by `offset` (where the
 * viewport's corner is in the image, in CSS pixels) and times `scale` (image
 * pixels per CSS pixel); with its box, in whole pixels, clipped to the image
 * (`width` by `height`). Null when no part of it is on the image.
 */
export function regionInImage(
  region: CaptureRegion,
  offset: Point,
  scale: number,
  width: number,
  height: number,
): { outline: Point[]; box: Box } | null {
  const outline = regionOutline(region).map((p) => ({ x: (p.x + offset.x) * scale, y: (p.y + offset.y) * scale }));
  const bounds = boundsOf(outline);
  const left = Math.max(0, Math.floor(bounds.x));
  const top = Math.max(0, Math.floor(bounds.y));
  const right = Math.min(width, Math.ceil(bounds.x + bounds.width));
  const bottom = Math.min(height, Math.ceil(bounds.y + bounds.height));
  if (right - left < 1 || bottom - top < 1) return null;
  return { outline, box: { x: left, y: top, width: right - left, height: bottom - top } };
}
