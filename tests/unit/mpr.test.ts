import { describe, expect, it } from 'vitest';
import { MIN_MPR_IMAGES, mprEligibility, planeOrientation } from '@/lib/dicom/mpr';
import { orientationLabels } from '@/lib/dicom/orientation';
import type { DicomInstance, Orientation, Vec3 } from '@/types/dicom';
import { makeInstance } from '../support/instances';

const AXIAL: Orientation = [1, 0, 0, 0, 1, 0];

/** An axial stack at the given z positions (mm). */
function stack(zs: readonly number[], extra: (i: number) => Partial<DicomInstance['metadata']> = () => ({})): DicomInstance[] {
  return zs.map((z, i) =>
    makeInstance({ imagePositionPatient: [0, 0, z], imageOrientationPatient: AXIAL, instanceNumber: i + 1, ...extra(i) }),
  );
}

const evenly = (n: number, spacing = 2.5) => Array.from({ length: n }, (_, i) => i * spacing);

describe('mprEligibility', () => {
  it('accepts an evenly spaced parallel stack, in any file order, and reports its spacing', () => {
    expect(mprEligibility(stack(evenly(48)))).toEqual({ ok: true, spacing: 2.5 });
    expect(mprEligibility(stack([10, 0, 5, 20, 15]))).toEqual({ ok: true, spacing: 5 });
    // Tiny rounding in the stored positions is fine.
    expect(mprEligibility(stack([0, 2.5001, 4.9998, 7.5, 10.0002])).ok).toBe(true);
  });

  it('refuses too few slices', () => {
    const result = mprEligibility(stack(evenly(MIN_MPR_IMAGES - 1)));
    expect(result).toEqual({ ok: false, reason: `MPR needs at least ${MIN_MPR_IMAGES} slices; this series has 4.` });
    expect(mprEligibility(stack([0])).ok).toBe(false);
  });

  it('refuses missing geometry, mixed sizes and multi-frame images', () => {
    expect(mprEligibility(stack(evenly(6), (i) => (i === 3 ? { imagePositionPatient: null } : {})))).toMatchObject({
      ok: false,
      reason: expect.stringContaining('no position'),
    });
    expect(mprEligibility(stack(evenly(6), () => ({ imageOrientationPatient: null })))).toMatchObject({
      reason: expect.stringContaining('no orientation'),
    });
    expect(mprEligibility(stack(evenly(6), (i) => (i === 2 ? { rows: 8 } : {})))).toMatchObject({
      reason: 'The images are not all the same size.',
    });
    expect(mprEligibility(stack(evenly(6), () => ({ numberOfFrames: 4 })))).toMatchObject({
      reason: 'Multi-frame images cannot be reconstructed.',
    });
  });

  it('refuses a localiser mixed into the stack', () => {
    const sagittal: Orientation = [0, 1, 0, 0, 0, -1];
    const result = mprEligibility(stack(evenly(6), (i) => (i === 0 ? { imageOrientationPatient: sagittal } : {})));
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining('not parallel') });
  });

  it('refuses duplicate positions, uneven spacing and gantry tilt', () => {
    expect(mprEligibility(stack([0, 2.5, 2.5, 5, 7.5, 10]))).toMatchObject({
      reason: 'Two or more images share a slice position.',
    });
    expect(mprEligibility(stack([0, 2.5, 5, 10, 12.5, 15]))).toMatchObject({
      reason: 'The slice spacing is uneven (2.5 to 5 mm), so reformatted images would be distorted.',
    });
    const tilted = stack(evenly(8)).map((instance, i) =>
      makeInstance({ ...instance.metadata, sopInstanceUID: undefined, imagePositionPatient: [0, i * 0.5, i * 2.5] }),
    );
    expect(mprEligibility(tilted)).toMatchObject({ reason: expect.stringContaining('gantry tilt') });
  });
});

describe('planeOrientation', () => {
  // Cornerstone's MPR camera presets: [viewUp, viewPlaneNormal].
  const cameras: Record<string, [Vec3, Vec3]> = {
    axial: [[0, -1, 0], [0, 0, -1]],
    sagittal: [[0, 0, 1], [1, 0, 0]],
    coronal: [[0, 0, 1], [0, -1, 0]],
  };

  it('labels the reformatted planes in the radiological convention', () => {
    const labels = (plane: string) => orientationLabels(planeOrientation(...(cameras[plane] as [Vec3, Vec3])));
    expect(labels('axial')).toEqual({ left: 'R', right: 'L', top: 'A', bottom: 'P' });
    expect(labels('sagittal')).toEqual({ left: 'A', right: 'P', top: 'H', bottom: 'F' });
    expect(labels('coronal')).toEqual({ left: 'R', right: 'L', top: 'H', bottom: 'F' });
  });
});
