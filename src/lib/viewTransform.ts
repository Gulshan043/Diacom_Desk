/**
 * Rotating and flipping the displayed image. Pure data and arithmetic, no
 * Cornerstone imports, so the rules can be unit tested.
 *
 * Rotation is clockwise on screen, in quarter turns. Flips are about the
 * screen's axes: horizontal mirrors left and right, vertical top and bottom.
 * Measurements are anchored to the image, so they turn and mirror with it.
 */

/** How the image is turned and mirrored on screen, as Cornerstone reports it. */
export interface ImageTransform {
  /** Clockwise, in degrees: 0, 90, 180 or 270. */
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

export const NO_TRANSFORM: ImageTransform = { rotation: 0, flipHorizontal: false, flipVertical: false };

export type TransformAction = 'rotateRight' | 'rotateLeft' | 'flipHorizontal' | 'flipVertical' | 'clear';

export interface TransformActionInfo {
  action: TransformAction;
  label: string;
  /** Ctrl (or Cmd on a Mac) with this arrow key (KeyboardEvent.key); none for Clear. */
  arrowKey?: 'ArrowRight' | 'ArrowLeft' | 'ArrowUp' | 'ArrowDown';
  /** Human-readable key, for the menu. */
  shortcut?: string;
}

/** In menu order. Reset View (R) also clears rotation and flips, with zoom, pan and window/level. */
export const TRANSFORM_ACTIONS: readonly TransformActionInfo[] = [
  { action: 'rotateRight', label: 'Rotate Right', arrowKey: 'ArrowRight', shortcut: 'Ctrl+→' },
  { action: 'rotateLeft', label: 'Rotate Left', arrowKey: 'ArrowLeft', shortcut: 'Ctrl+←' },
  { action: 'flipHorizontal', label: 'Flip Horizontal', arrowKey: 'ArrowDown', shortcut: 'Ctrl+↓' },
  { action: 'flipVertical', label: 'Flip Vertical', arrowKey: 'ArrowUp', shortcut: 'Ctrl+↑' },
  { action: 'clear', label: 'Clear Transform' },
];

/**
 * The nearest quarter turn in [0, 360). Cornerstone works the rotation out
 * from its camera, so it comes back as e.g. 89.99999 or -0.
 */
export function quarterTurn(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  const turns = Math.round(degrees / 90) % 4;
  return ((turns + 4) % 4) * 90;
}

export function isIdentity(transform: ImageTransform): boolean {
  return quarterTurn(transform.rotation) === 0 && !transform.flipHorizontal && !transform.flipVertical;
}

/**
 * The transform after `action`. Cornerstone measures the angle from the
 * mirrored image, so adding 90° turns it clockwise on screen whatever the
 * flips (checked in the browser against the edge labels).
 */
export function applyTransformAction(current: ImageTransform, action: TransformAction): ImageTransform {
  const rotateBy = (clockwise: number) => quarterTurn(current.rotation + clockwise);
  switch (action) {
    case 'rotateRight':
      return { ...current, rotation: rotateBy(90) };
    case 'rotateLeft':
      return { ...current, rotation: rotateBy(-90) };
    case 'flipHorizontal':
      return { ...current, flipHorizontal: !current.flipHorizontal };
    case 'flipVertical':
      return { ...current, flipVertical: !current.flipVertical };
    case 'clear':
      return NO_TRANSFORM;
  }
}

/** Short overlay text such as "Rot 90° · Flip H", or null when the image is shown as stored. */
export function describeTransform(transform: ImageTransform): string | null {
  const parts: string[] = [];
  const rotation = quarterTurn(transform.rotation);
  if (rotation) parts.push(`Rot ${rotation}°`);
  if (transform.flipHorizontal) parts.push('Flip H');
  if (transform.flipVertical) parts.push('Flip V');
  return parts.length ? parts.join(' · ') : null;
}
