/** A point or a top-left corner, in CSS pixels from the top-left of the box that holds the image. */
export interface BoxPoint {
  x: number;
  y: number;
}

/**
 * Where the touch loupe goes for a finger at `finger`, in a box of `width` ×
 * `height` (all in CSS pixels): centred above the finger and `gap` clear of
 * it, since a finger comes from below. Near the top, where there is no room
 * above, it goes beside the finger instead, on the side with more room (a
 * right thumb on the right half puts it on the left). It always stays inside
 * the box, pinned to the top-left when the box is smaller than the loupe.
 */
export function placeTouchLoupe(finger: BoxPoint, width: number, height: number, size: number, gap: number): BoxPoint {
  const above = finger.y - gap - size;
  const position =
    above >= 0
      ? { x: finger.x - size / 2, y: above }
      : { x: finger.x > width / 2 ? finger.x - gap - size : finger.x + gap, y: finger.y - size / 2 };
  return {
    x: Math.max(0, Math.min(position.x, width - size)),
    y: Math.max(0, Math.min(position.y, height - size)),
  };
}
