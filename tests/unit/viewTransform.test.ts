import { describe, expect, it } from 'vitest';
import { planeOrientation } from '@/lib/dicom/mpr';
import { orientationLabels } from '@/lib/dicom/orientation';
import { commandForKey } from '@/lib/shortcuts';
import {
  NO_TRANSFORM,
  TRANSFORM_ACTIONS,
  applyTransformAction,
  describeTransform,
  isIdentity,
  quarterTurn,
  type ImageTransform,
} from '@/lib/viewTransform';
import type { Orientation } from '@/types/dicom';

const t = (over: Partial<ImageTransform> = {}): ImageTransform => ({ ...NO_TRANSFORM, ...over });

describe('quarterTurn', () => {
  it('rounds Cornerstone angles to a quarter turn in [0, 360)', () => {
    expect(quarterTurn(89.99999)).toBe(90);
    expect(quarterTurn(-0)).toBe(0);
    expect(quarterTurn(-90)).toBe(270);
    expect(quarterTurn(360)).toBe(0);
    expect(quarterTurn(450)).toBe(90);
    expect(quarterTurn(Number.NaN)).toBe(0);
  });
});

describe('applyTransformAction', () => {
  it('rotates right and left by quarter turns, wrapping around', () => {
    expect(applyTransformAction(NO_TRANSFORM, 'rotateRight')).toEqual(t({ rotation: 90 }));
    expect(applyTransformAction(NO_TRANSFORM, 'rotateLeft')).toEqual(t({ rotation: 270 }));
    expect(applyTransformAction(t({ rotation: 270 }), 'rotateRight')).toEqual(NO_TRANSFORM);
    let current = NO_TRANSFORM;
    for (let i = 0; i < 4; i++) current = applyTransformAction(current, 'rotateRight');
    expect(current).toEqual(NO_TRANSFORM);
  });

  it('moves the angle the same way whatever the flips (Cornerstone measures it from the mirrored image)', () => {
    expect(applyTransformAction(t({ flipHorizontal: true }), 'rotateRight')).toEqual(
      t({ rotation: 90, flipHorizontal: true }),
    );
    expect(applyTransformAction(t({ flipVertical: true }), 'rotateLeft').rotation).toBe(270);
    expect(applyTransformAction(t({ flipHorizontal: true, flipVertical: true }), 'rotateRight').rotation).toBe(90);
  });

  it('toggles flips without turning the image', () => {
    expect(applyTransformAction(t({ rotation: 90 }), 'flipHorizontal')).toEqual(
      t({ rotation: 90, flipHorizontal: true }),
    );
    expect(applyTransformAction(t({ flipVertical: true }), 'flipVertical')).toEqual(NO_TRANSFORM);
  });

  it('clears every transform', () => {
    expect(applyTransformAction(t({ rotation: 180, flipHorizontal: true, flipVertical: true }), 'clear')).toEqual(
      NO_TRANSFORM,
    );
  });
});

describe('describeTransform', () => {
  it('describes rotation and flips for the overlay', () => {
    expect(describeTransform(NO_TRANSFORM)).toBeNull();
    expect(describeTransform(t({ rotation: 90 }))).toBe('Rot 90°');
    expect(describeTransform(t({ rotation: 270, flipHorizontal: true, flipVertical: true }))).toBe(
      'Rot 270° · Flip H · Flip V',
    );
    expect(isIdentity(t({ rotation: 359.9999 }))).toBe(true);
    expect(isIdentity(t({ flipVertical: true }))).toBe(false);
  });
});

describe('screen orientation labels', () => {
  // An axial image: rows run to the patient's left, columns to the back.
  const axial: Orientation = [1, 0, 0, 0, 1, 0];
  // Cornerstone's initial camera for it (StackViewport._getCameraOrientation).
  const viewUp = [0, -1, 0] as const;
  const viewPlaneNormal = [0, 0, -1] as const;

  it('match the stored image when the camera is untouched', () => {
    const screen = planeOrientation([...viewUp], [...viewPlaneNormal]);
    expect(orientationLabels(screen)).toEqual(orientationLabels(axial));
    expect(orientationLabels(screen)).toEqual({ top: 'A', bottom: 'P', left: 'R', right: 'L' });
  });

  it('follow a quarter turn of the camera', () => {
    // Turned clockwise on screen: the patient's right (was left) is now at the top.
    const screen = planeOrientation([-1, 0, 0], [...viewPlaneNormal]);
    expect(orientationLabels(screen)).toEqual({ top: 'R', bottom: 'L', left: 'P', right: 'A' });
  });
});

describe('Rotate menu keys', () => {
  const transform = (action: string) => ({ type: 'transform', action });

  it('maps Ctrl or Cmd with the arrow keys', () => {
    expect(commandForKey({ key: 'ArrowRight', ctrlKey: true })).toEqual(transform('rotateRight'));
    expect(commandForKey({ key: 'ArrowLeft', ctrlKey: true })).toEqual(transform('rotateLeft'));
    expect(commandForKey({ key: 'ArrowDown', ctrlKey: true })).toEqual(transform('flipHorizontal'));
    expect(commandForKey({ key: 'ArrowUp', metaKey: true })).toEqual(transform('flipVertical'));
  });

  it('keeps plain arrows for slices and leaves other combinations to the browser', () => {
    expect(commandForKey({ key: 'ArrowDown' })).toEqual({ type: 'step', delta: 1 });
    expect(commandForKey({ key: 'ArrowLeft' })).toBeNull();
    expect(commandForKey({ key: 'ArrowRight', ctrlKey: true, shiftKey: true })).toBeNull();
    expect(commandForKey({ key: 'ArrowRight', ctrlKey: true, altKey: true })).toBeNull();
    expect(commandForKey({ key: 'r', ctrlKey: true })).toBeNull();
  });

  it('lists every action once, in menu order, each arrow used once', () => {
    expect(TRANSFORM_ACTIONS.map((a) => a.action)).toEqual([
      'rotateRight',
      'rotateLeft',
      'flipHorizontal',
      'flipVertical',
      'clear',
    ]);
    const arrows = TRANSFORM_ACTIONS.flatMap((a) => (a.arrowKey ? [a.arrowKey] : []));
    expect(new Set(arrows).size).toBe(4);
    expect(TRANSFORM_ACTIONS.find((a) => a.action === 'clear')?.shortcut).toBeUndefined();
  });
});
