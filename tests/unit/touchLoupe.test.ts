import { describe, expect, it } from 'vitest';
import { placeTouchLoupe } from '@/lib/touchLoupe';

// A phone's pane: 390 × 700, a 120 px loupe kept 40 px clear of the finger.
const place = (x: number, y: number, width = 390, height = 700) => placeTouchLoupe({ x, y }, width, height, 120, 40);

describe('placeTouchLoupe', () => {
  it('centres the loupe above the finger, clear of it', () => {
    expect(place(200, 400)).toEqual({ x: 140, y: 240 });
  });

  it('keeps it inside the box when the finger is near a side', () => {
    expect(place(20, 400)).toEqual({ x: 0, y: 240 });
    expect(place(380, 400)).toEqual({ x: 270, y: 240 });
  });

  it('uses the space right at the top when it just fits above', () => {
    expect(place(200, 160)).toEqual({ x: 140, y: 0 });
  });

  it('puts it beside the finger, on the roomier side, when there is no room above', () => {
    // Right half: to the left of the finger.
    expect(place(300, 100)).toEqual({ x: 140, y: 40 });
    // Left half: to the right of it.
    expect(place(90, 100)).toEqual({ x: 130, y: 40 });
    // At the very top it still stays in the box.
    expect(place(300, 10)).toEqual({ x: 140, y: 0 });
  });

  it('pins it to the top-left of a box smaller than the loupe', () => {
    expect(place(50, 50, 100, 80)).toEqual({ x: 0, y: 0 });
  });
});
