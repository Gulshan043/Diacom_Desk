import { describe, expect, it } from 'vitest';
import { MIN_REGION_SIZE, boundsOf, isUsableRegion, regionInImage, regionOutline } from '@/lib/cornerstone/captureRegion';

describe('key image regions', () => {
  it('outlines a rectangle dragged either way by its four corners', () => {
    const up = regionOutline({ kind: 'rect', from: { x: 50, y: 40 }, to: { x: 10, y: 20 } });
    expect(up).toEqual([
      { x: 10, y: 20 },
      { x: 50, y: 20 },
      { x: 50, y: 40 },
      { x: 10, y: 40 },
    ]);
    expect(boundsOf(up)).toEqual({ x: 10, y: 20, width: 40, height: 20 });
    expect(boundsOf([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it('takes only regions that enclose something', () => {
    expect(isUsableRegion({ kind: 'rect', from: { x: 0, y: 0 }, to: { x: 30, y: 30 } })).toBe(true);
    // A click, or a line.
    expect(isUsableRegion({ kind: 'rect', from: { x: 5, y: 5 }, to: { x: 6, y: 6 } })).toBe(false);
    expect(isUsableRegion({ kind: 'rect', from: { x: 0, y: 0 }, to: { x: 100, y: MIN_REGION_SIZE - 1 } })).toBe(false);
    expect(
      isUsableRegion({
        kind: 'outline',
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 100 },
        ],
      }),
    ).toBe(false);
    expect(
      isUsableRegion({
        kind: 'outline',
        points: [
          { x: 0, y: 0 },
          { x: 40, y: 0 },
          { x: 20, y: 30 },
        ],
      }),
    ).toBe(true);
  });

  it('maps a region into the image pixels, in whole pixels, clipped to the image', () => {
    // A 2x canvas whose corner is 5 CSS px left of the viewport's.
    const found = regionInImage({ kind: 'rect', from: { x: 10.2, y: 10 }, to: { x: 60, y: 30.4 } }, { x: 5, y: 0 }, 2, 200, 100);
    expect(found?.box).toEqual({ x: 30, y: 20, width: 100, height: 41 });
    expect(found?.outline[0]).toEqual({ x: 30.4, y: 20 });
    // Partly off the image: what is on it.
    const edge = regionInImage({ kind: 'rect', from: { x: -20, y: 90 }, to: { x: 20, y: 140 } }, { x: 0, y: 0 }, 1, 200, 100);
    expect(edge?.box).toEqual({ x: 0, y: 90, width: 20, height: 10 });
    // Wholly off it: nothing.
    expect(regionInImage({ kind: 'rect', from: { x: 300, y: 0 }, to: { x: 400, y: 50 } }, { x: 0, y: 0 }, 1, 200, 100)).toBeNull();
  });
});
